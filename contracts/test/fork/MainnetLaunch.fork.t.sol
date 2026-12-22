// SPDX-License-Identifier: MIT
pragma solidity >=0.8.23 <0.9.0;

import {Test} from "forge-std/Test.sol";
import {ERC1967Utils} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Utils.sol";
import {TimelockController} from "@openzeppelin/contracts/governance/TimelockController.sol";

import {DeployQuestVoteEnforcer, ISafe} from "../../script/DeployQuestVoteEnforcer.s.sol";
import {QuestVoteEnforcer} from "../../src/QuestVoteEnforcer.sol";
import {IMultiVault} from "../../src/interfaces/IMultiVault.sol";

/// @notice The settings a Safe 1.3.0 changes through a transaction to itself, which a test sends by
///         pranking the Safe.
interface ISafeSettings {
    /// @notice Replaces `oldOwner`, listed after `prevOwner`, with `newOwner`.
    function swapOwner(address prevOwner, address oldOwner, address newOwner) external;
    /// @notice Adds a signer and sets the threshold.
    function addOwnerWithThreshold(address owner, uint256 threshold) external;
    /// @notice Sets the number of signatures a transaction needs.
    function changeThreshold(uint256 threshold) external;
    /// @notice Enables a module, which then executes through the Safe with no signature.
    function enableModule(address module) external;
}

/// @notice The mainnet launch on a fork of 1155 (spec ADRs 0138-0140). setUp sends, from the DAO's
///         Safe, the calls the graph script prints for its batch (spec ADRs 0127, 0134), then the
///         deploy script deploys with the settings it pins, the Safe its only admin. Runs only when
///         `INTUITION_MAINNET_RPC` is set, against a local anvil fork; skipped otherwise.
contract MainnetLaunchForkTest is Test {
    IMultiVault internal constant VAULT = IMultiVault(0x6E35cF57A41fA15eA0EaE9C33e751b01A784Fe7e);
    address internal constant SAFE = 0x73AAEc7C83d76EaE2Ae5D7C521FDa64910839658;
    /// The atoms the graph's triples link, read on 1155 at block 12848864 (2026-12-22).
    bytes32 internal constant DAO_ATOM = 0x5dc027fe54ecf0c80c68c69ee2875d8cde2fbd969387845a516016b2784b4b52;
    bytes32 internal constant INTUITION_BOX = 0x2cf7041d688c5c89d3a3771388d500214ba46c74e91d45f1c40081693ff8f34c;
    bytes32 internal constant COLLECTION = 0x70e9055f0120aafbcea9d002f814de8b2bfdd45440a7b1c4497e8f0d39cb9f6c;
    /// The two proposals of the collection the app's admins scheduled, which the batch files
    /// (spec ADR 0139): "Give actionable feedback" and "Implement a feedback".
    bytes32 internal constant QUEST_1 = 0xa9330e885dd2c61fb2e72afa090b8a80949976d9623181813bb532994cf9dc6b;
    bytes32 internal constant QUEST_2 = 0x0ddf18a291822c9238c656cb60555ca5890c12b07d62b3c568546fdf4c5dc0a1;
    /// The predicates' data, as the graph script pins them on IPFS: the same data, the same ids.
    string internal constant OF = "ipfs://bafkreihh4wrsxwapbzvrg4nlhuuzpah36zths2uvq3ic25z5eidpdyylpy";
    string internal constant IS_DOMAIN_OF = "ipfs://bafkreidg67wcvkabnlpfjring3nriq6uiipg44da55qotuqe5gqjf2ujda";
    string internal constant IS_SUBDOMAIN_OF = "ipfs://bafkreihpqxg4546gyxnputlq3ln54cfpcfyie4ljnrupuecs2lpm53irua";
    string internal constant HAS_VOTING_ACCOUNT = "ipfs://bafkreie6rcicp6pmbvugvjjgezmigpdxpijhf4oivbkjijf5dl2mfle3qq";
    string internal constant HAS_DELEGATION_MANAGER =
        "ipfs://bafkreig3ipdjaipick466bqyup5anahhnxi5qofb4syjbgdfz5hxyjp2pq";
    /// An app admin, who holds the two quests' schedules on 1155.
    address internal constant APP_ADMIN = 0x868fE5943fc9F1f515b72601951eFA20B693Daf0;

    DeployQuestVoteEnforcer internal script;
    address internal deployer = makeAddr("deployer");
    /// The fork's state before the batch, to test a deployment that comes first.
    uint256 internal beforeTheGraph;
    bool internal hadTheGraph;

    function setUp() public {
        string memory rpc = vm.envOr("INTUITION_MAINNET_RPC", string(""));
        if (bytes(rpc).length == 0) {
            vm.skip(true);
            return;
        }
        uint256 forkBlock = vm.envOr("INTUITION_MAINNET_FORK_BLOCK", uint256(0));
        if (forkBlock == 0) vm.createSelectFork(rpc);
        else vm.createSelectFork(rpc, forkBlock);
        assertEq(block.chainid, 1155, "not Intuition mainnet");
        script = new DeployQuestVoteEnforcer();
        hadTheGraph = VAULT.isTermCreated(script.MAINNET_SUBDOMAIN_OF_ID());
        beforeTheGraph = vm.snapshotState();
        _sendTheGraphBatchAsTheSafe();
    }

    /// The graph script's batch, in its order: the missing predicates, then the DAO triple, the
    /// collection's domain triple, and the two quests' claims (spec ADR 0134). The Safe first
    /// receives the costs, as it will on chain.
    function _sendTheGraphBatchAsTheSafe() internal {
        string[5] memory predicates = [OF, IS_DOMAIN_OF, IS_SUBDOMAIN_OF, HAS_VOTING_ACCOUNT, HAS_DELEGATION_MANAGER];
        for (uint256 i; i < predicates.length; ++i) {
            _atomAsTheSafe(predicates[i]);
        }
        bytes32 ofAtom = VAULT.calculateAtomId(bytes(OF));
        bytes32 dao = _tripleAsTheSafe(DAO_ATOM, ofAtom, INTUITION_BOX);
        _tripleAsTheSafe(COLLECTION, VAULT.calculateAtomId(bytes(IS_DOMAIN_OF)), dao);
        bytes32 subdomainOf = VAULT.calculateAtomId(bytes(IS_SUBDOMAIN_OF));
        _tripleAsTheSafe(QUEST_1, subdomainOf, COLLECTION);
        _tripleAsTheSafe(QUEST_2, subdomainOf, COLLECTION);
    }

    function _atomAsTheSafe(string memory data) internal returns (bytes32 id) {
        id = VAULT.calculateAtomId(bytes(data));
        if (VAULT.isTermCreated(id)) return id;
        uint256 cost = VAULT.getAtomCost();
        bytes[] memory datas = new bytes[](1);
        datas[0] = bytes(data);
        uint256[] memory assets = new uint256[](1);
        assets[0] = cost;
        vm.deal(SAFE, SAFE.balance + cost);
        vm.prank(SAFE);
        VAULT.createAtoms{value: cost}(datas, assets);
    }

    function _tripleAsTheSafe(bytes32 s, bytes32 p, bytes32 o) internal returns (bytes32 id) {
        id = VAULT.calculateTripleId(s, p, o);
        if (VAULT.isTermCreated(id)) return id;
        uint256 cost = VAULT.getTripleCost();
        bytes32[] memory ss = new bytes32[](1);
        bytes32[] memory ps = new bytes32[](1);
        bytes32[] memory os = new bytes32[](1);
        uint256[] memory assets = new uint256[](1);
        ss[0] = s;
        ps[0] = p;
        os[0] = o;
        assets[0] = cost;
        vm.deal(SAFE, SAFE.balance + cost);
        vm.prank(SAFE);
        VAULT.createTriples{value: cost}(ss, ps, os, assets);
    }

    /// A created term of the triple type (1), as the deploy script reads the DAO's.
    function _isTriple(bytes32 id) internal view returns (bool) {
        return VAULT.isTermCreated(id) && VAULT.getVaultType(id) == 1;
    }

    function _safeAlone() internal pure returns (address[] memory list) {
        list = new address[](1);
        list[0] = SAFE;
    }

    function _deploy() internal returns (DeployQuestVoteEnforcer.Deployment memory) {
        return script.deploy(deployer, 1155, script.mainnetConfig(), SAFE, _safeAlone());
    }

    /// The ids the deploy script pins are those the Safe's batch creates.
    function test_Graph_CreatesThePinnedIds() public view {
        bytes32 ofAtom = VAULT.calculateAtomId(bytes(OF));
        assertEq(VAULT.calculateTripleId(DAO_ATOM, ofAtom, INTUITION_BOX), script.MAINNET_DAO_ID());
        assertTrue(_isTriple(script.MAINNET_DAO_ID()), "no DAO triple");
        assertEq(VAULT.calculateAtomId(bytes(IS_SUBDOMAIN_OF)), script.MAINNET_SUBDOMAIN_OF_ID());
        assertTrue(VAULT.isAtom(script.MAINNET_SUBDOMAIN_OF_ID()), "no is subdomain of atom");
        bytes32 subdomainOf = script.MAINNET_SUBDOMAIN_OF_ID();
        assertTrue(_isTriple(VAULT.calculateTripleId(QUEST_1, subdomainOf, COLLECTION)), "quest 1 not filed");
        assertTrue(_isTriple(VAULT.calculateTripleId(QUEST_2, subdomainOf, COLLECTION)), "quest 2 not filed");
    }

    /// On 1155 `run` reads only `EXPECTED_CHAIN_ID`: every other variable holds a wrong value here,
    /// and the deployment still takes the pinned settings (the only test here that sets variables).
    function test_Run_DeploysWithThePinnedSettingsOnly() public {
        vm.setEnv("EXPECTED_CHAIN_ID", "1155");
        vm.setEnv("MULTIVAULT_ADDRESS", vm.toString(address(0x2Ece8D4dEdcB9918A398528f3fa4688b1d2CAB91)));
        vm.setEnv("DAO_TERM_ID", vm.toString(DAO_ATOM));
        vm.setEnv("COLLECTION_TERM_ID", vm.toString(QUEST_1));
        vm.setEnv("BEST_OF_TERM_ID", vm.toString(QUEST_2));
        vm.setEnv("SUBDOMAIN_OF_TERM_ID", vm.toString(INTUITION_BOX));
        vm.setEnv("STARTS_ON_TERM_ID", vm.toString(QUEST_1));
        vm.setEnv("ENDS_ON_TERM_ID", vm.toString(QUEST_2));
        vm.setEnv("SAFE_ADDRESS", vm.toString(APP_ADMIN));
        vm.setEnv("QUEST_ADMIN_ADDRESSES", vm.toString(APP_ADMIN));
        DeployQuestVoteEnforcer.Deployment memory d = script.run();
        QuestVoteEnforcer e = d.enforcer;
        QuestVoteEnforcer.Config memory pinned = script.mainnetConfig();
        assertEq(address(e.MULTI_VAULT()), address(pinned.multiVault));
        assertEq(address(e.DELEGATION_MANAGER()), address(pinned.delegationManager));
        assertEq(e.DAO_ID(), pinned.daoId);
        assertEq(e.COLLECTION_ID(), pinned.collectionId);
        assertEq(e.BEST_OF_ID(), pinned.bestOfId);
        assertEq(e.SUBDOMAIN_OF_ID(), pinned.subdomainOfId);
        assertEq(e.STARTS_ON_ID(), pinned.startsOnId);
        assertEq(e.ENDS_ON_ID(), pinned.endsOnId);
        assertEq(e.DELEGATE_OPENS(), pinned.delegateOpens);
        assertEq(e.DELEGATE_CLOSES(), pinned.delegateCloses);
        assertEq(e.owner(), SAFE, "the Safe does not keep the admin list");
        assertEq(e.pauser(), SAFE);
        assertEq(e.timelock(), address(d.timelock));
        assertTrue(e.isAdmin(SAFE), "the Safe is not an admin");
        assertFalse(e.isAdmin(APP_ADMIN), "an app admin is listed");
        assertFalse(e.paused());
        address implementation = address(uint160(uint256(vm.load(address(e), ERC1967Utils.IMPLEMENTATION_SLOT))));
        assertEq(implementation, address(d.implementation));
    }

    /// The Timelock as on 13579: no delay at the launch (spec ADR 0132), the Safe alone drives it,
    /// and the deploying wallet keeps no role (spec ADR 0138).
    function test_Deploy_TheSafeAloneDrivesTheTimelock() public {
        TimelockController t = _deploy().timelock;
        assertEq(t.getMinDelay(), 0);
        assertTrue(t.hasRole(t.PROPOSER_ROLE(), SAFE));
        assertTrue(t.hasRole(t.CANCELLER_ROLE(), SAFE));
        assertTrue(t.hasRole(t.EXECUTOR_ROLE(), SAFE));
        assertTrue(t.hasRole(t.DEFAULT_ADMIN_ROLE(), address(t)));
        bytes32[4] memory roles = [t.DEFAULT_ADMIN_ROLE(), t.PROPOSER_ROLE(), t.CANCELLER_ROLE(), t.EXECUTOR_ROLE()];
        for (uint256 i; i < roles.length; ++i) {
            assertFalse(t.hasRole(roles[i], deployer), "the deployer kept a role");
            assertFalse(t.hasRole(roles[i], address(0)), "anyone holds a role");
        }
    }

    /// Before the Safe's batch, the `is subdomain of` atom is missing: the deployment stops, so the
    /// launch runs in its order (spec ADR 0138).
    function test_RevertWhen_TheGraphIsNotCreatedYet() public {
        if (hadTheGraph) vm.skip(true, "the graph already exists at the fork's block");
        vm.revertToState(beforeTheGraph);
        QuestVoteEnforcer.Config memory c = script.mainnetConfig();
        address[] memory a = _safeAlone();
        vm.expectRevert(
            abi.encodeWithSelector(DeployQuestVoteEnforcer.NotAnAtom.selector, "SUBDOMAIN_OF_TERM_ID", c.subdomainOfId)
        );
        script.deploy(deployer, 1155, c, SAFE, a);
    }

    /// Once the signers raise the threshold (spec ADR 0131), the same Safe still passes.
    function test_Deploy_AcceptsTheSafeAtTwoOfThree() public {
        vm.prank(SAFE);
        ISafeSettings(SAFE).changeThreshold(2);
        assertEq(_deploy().enforcer.owner(), SAFE);
    }

    /// A signer swapped for another: not the Safe of spec ADR 0131.
    function test_RevertWhen_TheSafeHasAnotherSigner() public {
        address[] memory pinned = script.mainnetSafeSigners();
        vm.prank(SAFE);
        ISafeSettings(SAFE).swapOwner(pinned[1], pinned[2], makeAddr("stranger"));
        address[] memory now_ = ISafe(SAFE).getOwners();
        QuestVoteEnforcer.Config memory c = script.mainnetConfig();
        address[] memory a = _safeAlone();
        vm.expectRevert(abi.encodeWithSelector(DeployQuestVoteEnforcer.SafeSignersDiffer.selector, SAFE, pinned, now_));
        script.deploy(deployer, 1155, c, SAFE, a);
    }

    /// A fourth signer, who could act alone at a threshold of one.
    function test_RevertWhen_TheSafeHasAFourthSigner() public {
        address[] memory pinned = script.mainnetSafeSigners();
        vm.prank(SAFE);
        ISafeSettings(SAFE).addOwnerWithThreshold(makeAddr("fourth"), 1);
        address[] memory now_ = ISafe(SAFE).getOwners();
        QuestVoteEnforcer.Config memory c = script.mainnetConfig();
        address[] memory a = _safeAlone();
        vm.expectRevert(abi.encodeWithSelector(DeployQuestVoteEnforcer.SafeSignersDiffer.selector, SAFE, pinned, now_));
        script.deploy(deployer, 1155, c, SAFE, a);
    }

    /// A module executes through the Safe with no signature, so its holder would pause and upgrade
    /// alone (finding F-1).
    function test_RevertWhen_TheSafeHasAModule() public {
        address module = makeAddr("module");
        vm.prank(SAFE);
        ISafeSettings(SAFE).enableModule(module);
        QuestVoteEnforcer.Config memory c = script.mainnetConfig();
        address[] memory a = _safeAlone();
        vm.expectRevert(abi.encodeWithSelector(DeployQuestVoteEnforcer.SafeHasModule.selector, SAFE, module));
        script.deploy(deployer, 1155, c, SAFE, a);
    }

    function test_RevertWhen_TheSafeHasNoCode() public {
        vm.etch(SAFE, "");
        QuestVoteEnforcer.Config memory c = script.mainnetConfig();
        address[] memory a = _safeAlone();
        vm.expectRevert(abi.encodeWithSelector(DeployQuestVoteEnforcer.NoCodeAt.selector, SAFE));
        script.deploy(deployer, 1155, c, SAFE, a);
    }

    /// A wallet upgraded with EIP-7702 is refused whatever its delegate answers, here the Safe's
    /// own singleton: the wallet's key still signs alone.
    function test_RevertWhen_TheSafeIsAWalletUpgradedWithEip7702() public {
        address singleton = address(uint160(uint256(vm.load(SAFE, bytes32(0)))));
        vm.etch(SAFE, abi.encodePacked(hex"ef0100", singleton));
        QuestVoteEnforcer.Config memory c = script.mainnetConfig();
        address[] memory a = _safeAlone();
        vm.expectRevert(abi.encodeWithSelector(DeployQuestVoteEnforcer.NotASafe.selector, SAFE));
        script.deploy(deployer, 1155, c, SAFE, a);
    }

    function test_RevertWhen_TheSafeAnswersNoThreshold() public {
        vm.etch(SAFE, hex"00");
        QuestVoteEnforcer.Config memory c = script.mainnetConfig();
        address[] memory a = _safeAlone();
        vm.expectRevert(abi.encodeWithSelector(DeployQuestVoteEnforcer.NotASafe.selector, SAFE));
        script.deploy(deployer, 1155, c, SAFE, a);
    }
}
