// SPDX-License-Identifier: MIT
pragma solidity >=0.8.23 <0.9.0;

import {Test} from "forge-std/Test.sol";
import {StdInvariant} from "forge-std/StdInvariant.sol";
import {ModeLib} from "@erc7579/lib/ModeLib.sol";
import {IDelegationManager} from "@delegation-framework/interfaces/IDelegationManager.sol";

import {QuestVoteEnforcer} from "../src/QuestVoteEnforcer.sol";
import {IMultiVault} from "../src/interfaces/IMultiVault.sol";
import {MockMultiVault} from "./mocks/MockMultiVault.sol";
import {QuestVoteEnforcerV2Mock} from "./mocks/QuestVoteEnforcerV2Mock.sol";
import {EnforcerProxy} from "./utils/EnforcerProxy.sol";

/// @notice Drives random owner and delegated executions through three delegations of one wallet
///         on two quests, random clock moves, admin listing changes, cap choices, pauses and
///         upgrades, each hook run as the DelegationManager runs it, and records ghosts for the
///         properties of spec ADRs 0004, 0005 and 0110.
contract QuestVoteEnforcerHandler is Test {
    uint256 internal constant CURVE_ID = 1;
    uint256 internal constant CAP = 1 ether;

    MockMultiVault internal vault;
    QuestVoteEnforcer internal enforcer;
    address internal manager;
    address internal enforcerOwner;
    address internal admin;
    address internal wallet;
    bytes32[2] internal quests;
    bytes32[2] internal entryTriples;
    bytes32 internal entry;
    uint256 internal start;
    uint256 internal end;
    bytes32[3] internal hashes;
    address[3] internal delegates;
    /// The two implementations the Timelock switches between: the same storage and rules.
    address[2] internal implementations;

    /// @notice Accepted delegated executions per (delegation, quest) (ghost; ADR 0004 says at most one).
    mapping(bytes32 => mapping(bytes32 => uint256)) public delegatedUses;
    /// @notice Accepted delegated executions that broke a rule (ghosts; ADR 0005 says none).
    uint256 public delegatedRedemptionsAccepted;
    uint256 public delegatedOutsideWindow;
    uint256 public delegatedAboveCap;
    uint256 public delegatedWithUnlistedAdmin;
    uint256 public flagsSetByOwner;
    /// @notice Executions accepted while paused (ghost; ADR 0110 says none) and refused while paused.
    uint256 public acceptedWhilePaused;
    uint256 public refusedWhilePaused;
    /// @notice Accepted executions (ghosts): the campaign is not vacuous.
    uint256 public ownerExecutions;
    uint256 public delegatedVotes;
    uint256 public upgrades;

    constructor(
        MockMultiVault _vault,
        QuestVoteEnforcer _enforcer,
        address _manager,
        address _enforcerOwner,
        address _admin,
        address _wallet,
        bytes32[2] memory _quests,
        bytes32 _entry,
        uint256 _start,
        uint256 _end
    ) {
        vault = _vault;
        enforcer = _enforcer;
        manager = _manager;
        enforcerOwner = _enforcerOwner;
        admin = _admin;
        wallet = _wallet;
        quests = _quests;
        entry = _entry;
        start = _start;
        end = _end;
        for (uint256 i; i < 2; ++i) {
            entryTriples[i] = _vault.calculateTripleId(_entry, _enforcer.BEST_OF_ID(), _quests[i]);
        }
        hashes = [keccak256("delegation 1"), keccak256("delegation 2"), keccak256("delegation 3")];
        delegates = [makeAddr("delegate1"), makeAddr("delegate2"), makeAddr("subDelegate")];
        implementations = [address(new QuestVoteEnforcer()), address(new QuestVoteEnforcerV2Mock())];
    }

    /// @notice Moves the clock from before the start to after the end.
    function warp(uint256 seed) external {
        uint256 opens = start + enforcer.DELEGATE_OPENS();
        uint256 closes = end - enforcer.DELEGATE_CLOSES();
        // One warp in four goes anywhere from a day before the start to a day after the end; the
        // others stay inside the window, so every run also reaches accepted delegated votes.
        if (_roll(seed) % 4 == 0) vm.warp(bound(seed, start - 1 days, end + 1 days));
        else vm.warp(bound(seed, opens, closes));
    }

    /// @notice The enforcer's owner lists or delists the schedule admin.
    function setAdminListed(uint256 seed) external {
        // Delisted on one call in eight, listed otherwise: both states recur in every long run.
        bool listed = _roll(seed) % 8 != 0;
        if (enforcer.isAdmin(admin) == listed) return;
        vm.prank(enforcerOwner);
        enforcer.setAdmin(admin, listed);
    }

    /// @notice The Safe's two powers: the pauser pauses or unpauses, and on half of the calls the
    ///         Timelock also upgrades the proxy to one of the two implementations.
    function govern(uint256 seed) external {
        uint256 roll = _roll(seed);
        // Paused on one call in eight, unpaused otherwise, so a pause lasts until the next call:
        // the campaign stays mostly unpaused and every run still accepts delegated votes.
        bool paused = roll % 8 == 0;
        if (enforcer.paused() != paused) {
            vm.prank(enforcer.pauser());
            if (paused) enforcer.pause();
            else enforcer.unpause();
        }
        if ((roll >> 3) % 2 == 0) {
            vm.prank(enforcer.timelock());
            enforcer.upgradeToAndCall(implementations[(roll >> 4) % 2], "");
            ++upgrades;
        }
    }

    /// @notice A delegated execution: any delegation, quest, redeemer, value, deposit or redemption.
    function delegated(uint256 hashSeed, uint256 questSeed, uint256 redeemerSeed, uint256 value, uint256 kindSeed)
        external
    {
        bytes32 hash = hashes[hashSeed % 3];
        uint256 q = questSeed % 2;
        // A redemption on one call in eight; values up to 1.5 caps, so a third exceed the cap.
        bool redeem = _roll(kindSeed) % 8 == 0;
        value = bound(value, 0, CAP + CAP / 2);
        bool listed = enforcer.isAdmin(admin);
        if (!_hook(hash, q, _exec(q, value, redeem), delegates[redeemerSeed % 3])) return;
        ++delegatedVotes;
        ++delegatedUses[hash][quests[q]];
        if (redeem) ++delegatedRedemptionsAccepted;
        // forge-lint: disable-next-line(block-timestamp) - ghost mirrors the contract's rule
        if (block.timestamp < start + enforcer.DELEGATE_OPENS() || block.timestamp + enforcer.DELEGATE_CLOSES() > end) {
            ++delegatedOutsideWindow;
        }
        if (value > CAP && !redeem) ++delegatedAboveCap;
        if (!listed) ++delegatedWithUnlistedAdmin;
    }

    /// @notice An owner execution through any delegation: always accepted, never sets a flag.
    function owner(uint256 hashSeed, uint256 questSeed, uint256 value, bool redeem) external {
        bytes32 hash = hashes[hashSeed % 3];
        uint256 q = questSeed % 2;
        bool before = enforcer.isUsed(manager, hash, quests[q]);
        bool accepted = _hook(hash, q, _exec(q, bound(value, 0, 10 * CAP), redeem), wallet);
        // While paused the owner's path is refused too, which `_hook` records.
        if (enforcer.paused()) return;
        assertTrue(accepted, "owner refused");
        ++ownerExecutions;
        if (!before && enforcer.isUsed(manager, hash, quests[q])) ++flagsSetByOwner;
    }

    /// @notice Total accepted delegated executions on one (delegation, quest) pair.
    function usesOf(uint256 h, uint256 q) external view returns (uint256) {
        return delegatedUses[hashes[h]][quests[q]];
    }

    /// @notice Whether the enforcer is paused now.
    function isPaused() external view returns (bool) {
        return enforcer.paused();
    }

    /// @notice The proxy the handler drives.
    function enforcerProxy() external view returns (QuestVoteEnforcer) {
        return enforcer;
    }

    /// @notice Whether a pair that was ever used still reads as used.
    function flagKept(uint256 h, uint256 q) external view returns (bool) {
        return delegatedUses[hashes[h]][quests[q]] == 0 || enforcer.isUsed(manager, hashes[h], quests[q]);
    }

    /// The seed a branch is chosen by, hashed: the fuzzer favors round seeds (0, timestamps, 1e18),
    /// most of them multiples of small powers of two, which would keep one branch for whole runs
    /// (paused, delisted, outside the window) and leave runs with no accepted delegated vote.
    function _roll(uint256 seed) internal pure returns (uint256) {
        return uint256(keccak256(abi.encode(seed)));
    }

    function _exec(uint256 q, uint256 value, bool redeem) internal view returns (bytes memory) {
        return redeem
            ? abi.encodePacked(
                address(vault), uint256(0), abi.encodeCall(IMultiVault.redeem, (wallet, entryTriples[q], CURVE_ID, 1, 0))
            )
            : abi.encodePacked(
                address(vault), value, abi.encodeCall(IMultiVault.deposit, (wallet, entryTriples[q], CURVE_ID, 0))
            );
    }

    /// Runs the hook as the DelegationManager; true when it accepts. Delegation 2 names the DAO
    /// level, the others the collection (spec ADR 0112): both cover the two quests.
    function _hook(bytes32 hash, uint256 q, bytes memory exec, address redeemer) internal returns (bool) {
        bytes32 domain = hash == hashes[1] ? enforcer.DAO_ID() : enforcer.COLLECTION_ID();
        bytes memory terms = abi.encode(wallet, domain, CAP);
        bytes memory args = _args(quests[q]);
        bool paused = enforcer.paused();
        vm.prank(manager);
        try enforcer.beforeHook(terms, args, ModeLib.encodeSimpleSingle(), exec, hash, address(0), redeemer) {
            if (paused) ++acceptedWhilePaused;
            return true;
        } catch {
            if (paused) ++refusedWhilePaused;
            return false;
        }
    }

    function _args(bytes32 questId) internal view returns (bytes memory) {
        bytes32[] memory entries = new bytes32[](1);
        entries[0] = entry;
        return abi.encode(
            QuestVoteEnforcer.Args({
                questId: questId,
                entryIds: entries,
                startsOn: QuestVoteEnforcer.ScheduleWitness({timestamp: bytes(vm.toString(start)), admin: admin}),
                endsOn: QuestVoteEnforcer.ScheduleWitness({timestamp: bytes(vm.toString(end)), admin: admin})
            })
        );
    }
}

/// @notice Invariants of `QuestVoteEnforcer` over random call sequences (spec ADRs 0004, 0005), on
///         the proxy as deployed, across pauses and upgrades (spec ADR 0110).
contract QuestVoteEnforcerInvariantTest is StdInvariant, Test {
    uint64 internal constant OPENS = 3 days;
    uint64 internal constant CLOSES = 1 days;
    uint256 internal constant START = 1_765_152_000;
    uint256 internal constant END = START + 7 days;

    QuestVoteEnforcerHandler internal handler;
    /// The handler runs every hook as this DelegationManager, which needs code (ADR 0122).
    address internal manager = makeAddr("delegationManager");

    function setUp() public {
        MockMultiVault vault = new MockMultiVault();
        bytes32 bestOf = keccak256("best of");
        bytes32 dao = keccak256("(DAO, of, intuition.box)");
        bytes32 collection = keccak256("Intuition.box Quest");
        bytes32 startsOn = keccak256("starts_on");
        bytes32 endsOn = keccak256("ends_on");
        address enforcerOwner = makeAddr("enforcerOwner");
        address admin = makeAddr("questAdmin");
        address[] memory admins = new address[](1);
        admins[0] = admin;
        vault.setTermCreated(dao, true);
        vault.setTermCreated(collection, true);
        vm.etch(manager, hex"00");
        QuestVoteEnforcer enforcer = EnforcerProxy.deploy(
            new QuestVoteEnforcer(),
            QuestVoteEnforcer.Config({
                multiVault: IMultiVault(address(vault)),
                delegationManager: IDelegationManager(manager),
                daoId: dao,
                collectionId: collection,
                bestOfId: bestOf,
                startsOnId: startsOn,
                endsOnId: endsOn,
                delegateOpens: OPENS,
                delegateCloses: CLOSES
            }),
            enforcerOwner,
            makeAddr("timelock"),
            makeAddr("pauser"),
            admins
        );

        bytes32[2] memory quests = [keccak256("quest 1"), keccak256("quest 2")];
        for (uint256 i; i < 2; ++i) {
            vault.setTermCreated(vault.calculateTripleId(quests[i], bestOf, collection), true);
            _date(vault, quests[i], startsOn, START, admin);
            _date(vault, quests[i], endsOn, END, admin);
        }
        // Inside the delegation window, so short sequences already reach the delegated path.
        vm.warp(START + OPENS);

        handler = new QuestVoteEnforcerHandler(
            vault,
            enforcer,
            manager,
            enforcerOwner,
            admin,
            makeAddr("ownerWallet"),
            quests,
            keccak256("entry"),
            START,
            END
        );
        targetContract(address(handler));
    }

    function _date(MockMultiVault vault, bytes32 quest, bytes32 predicate, uint256 timestamp, address holder)
        internal
    {
        bytes32 atom = vault.calculateAtomId(bytes(vm.toString(timestamp)));
        vault.setTermCreated(atom, true);
        bytes32 triple = vault.calculateTripleId(quest, predicate, atom);
        vault.setTermCreated(triple, true);
        vault.setVaultType(triple, 1);
        vault.setShares(holder, triple, 1, 1);
    }

    /// A delegation is used at most once per quest, whoever redeems it (ADR 0004).
    function invariant_OneUsePerDelegationAndQuest() public view {
        for (uint256 h; h < 3; ++h) {
            for (uint256 q; q < 2; ++q) {
                assertLe(handler.usesOf(h, q), 1);
            }
        }
    }

    /// A delegate never redeems (ADR 0004).
    function invariant_NoDelegatedRedemption() public view {
        assertEq(handler.delegatedRedemptionsAccepted(), 0);
    }

    /// A delegate votes only inside `[start + DELEGATE_OPENS, end - DELEGATE_CLOSES]` (ADR 0005).
    function invariant_NoDelegatedVoteOutsideTheWindow() public view {
        assertEq(handler.delegatedOutsideWindow(), 0);
    }

    /// A delegate never sends more than the cap (ADR 0005).
    function invariant_NoDelegatedVoteAboveTheCap() public view {
        assertEq(handler.delegatedAboveCap(), 0);
    }

    /// A schedule counts only while its holder is a listed admin (ADR 0005).
    function invariant_NoDelegatedVoteOnAnUnlistedSchedule() public view {
        assertEq(handler.delegatedWithUnlistedAdmin(), 0);
    }

    /// The owner's path never writes a use flag (ADR 0005 check 4).
    function invariant_OwnerNeverSetsAFlag() public view {
        assertEq(handler.flagsSetByOwner(), 0);
    }

    /// While paused, no vote passes, the owner's or a delegate's (ADR 0110).
    function invariant_NoVoteWhilePaused() public view {
        assertEq(handler.acceptedWhilePaused(), 0);
    }

    /// No pause and no upgrade clears a use flag (ADRs 0004, 0110). Both implementations run V1's
    /// code on V1's layout, so this guards V1's own code; a later version's layout is
    /// `storage-layout/check.sh`'s to check.
    function invariant_NoFlagIsEverCleared() public view {
        for (uint256 h; h < 3; ++h) {
            for (uint256 q; q < 2; ++q) {
                assertTrue(handler.flagKept(h, q));
            }
        }
    }

    /// Every run of the campaign reaches both paths: the invariants above are not vacuous.
    function afterInvariant() public view {
        assertGt(handler.delegatedVotes(), 0, "no delegated vote accepted in this run");
        assertGt(handler.ownerExecutions(), 0, "no owner execution in this run");
    }

    /// The handler is not vacuous: from setUp, each path accepts an execution.
    function test_HandlerReachesBothPaths() public {
        handler.owner(0, 0, 1 ether, false);
        handler.delegated(0, 0, 0, 0.5 ether, 1);
        assertEq(handler.ownerExecutions(), 1);
        assertEq(handler.delegatedVotes(), 1);
        assertEq(handler.usesOf(0, 0), 1);
    }

    /// The pause and upgrade actions are not vacuous: while paused both paths are refused, the
    /// pause survives the upgrade, and after an unpause both accept again and the flag set before
    /// is still read.
    function test_HandlerPausesAndUpgrades() public {
        handler.delegated(0, 0, 0, 0.5 ether, 1);
        // `govern`'s hashed seeds: 5 pauses and upgrades to the V2 mock, 2 unpauses only.
        handler.govern(5);
        assertTrue(handler.isPaused());
        assertEq(handler.upgrades(), 1);
        assertEq(QuestVoteEnforcerV2Mock(address(handler.enforcerProxy())).version(), 2);
        handler.owner(0, 0, 1 ether, false);
        handler.delegated(0, 1, 0, 0.5 ether, 1);
        assertEq(handler.refusedWhilePaused(), 2);
        handler.govern(2);
        assertFalse(handler.isPaused());
        assertEq(handler.upgrades(), 1);
        handler.owner(0, 0, 1 ether, false);
        handler.delegated(0, 1, 0, 0.5 ether, 1);
        assertEq(handler.ownerExecutions(), 1);
        assertEq(handler.delegatedVotes(), 2);
        assertTrue(handler.flagKept(0, 0) && handler.flagKept(0, 1));
        assertEq(handler.acceptedWhilePaused(), 0);
    }
}
