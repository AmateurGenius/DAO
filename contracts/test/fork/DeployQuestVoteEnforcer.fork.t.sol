// SPDX-License-Identifier: MIT
pragma solidity >=0.8.23 <0.9.0;

import {Test} from "forge-std/Test.sol";
import {ERC1967Utils} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Utils.sol";
import {TimelockController} from "@openzeppelin/contracts/governance/TimelockController.sol";
import {Initializable} from "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import {IDelegationManager} from "@delegation-framework/interfaces/IDelegationManager.sol";

import {DeployQuestVoteEnforcer} from "../../script/DeployQuestVoteEnforcer.s.sol";
import {QuestVoteEnforcer} from "../../src/QuestVoteEnforcer.sol";
import {IMultiVault} from "../../src/interfaces/IMultiVault.sol";
import {SafeMock} from "../mocks/SafeMock.sol";

/// @notice The deploy script's guards and roles on a fork of 13579 (nothing is broadcast: inside a
///         test, `vm.startBroadcast` only records). Runs only when `INTUITION_TESTNET_RPC` is set,
///         like the fork suite. Ids are the testnet values of spec ADR 0008; testnet has no DAO
///         triple and no `is subdomain of` atom yet (spec ADR 0134), so setUp creates both on the
///         fork. Offsets are 3 days / 1 day, the delay 0 (spec ADR 0132).
contract DeployQuestVoteEnforcerForkTest is Test {
    IMultiVault internal constant VAULT = IMultiVault(0x2Ece8D4dEdcB9918A398528f3fa4688b1d2CAB91);
    bytes32 internal constant COLLECTION = 0xae2a10b4b578a90f843ca9b13ec2d6ee5471e0d67d9290852717e60ecab68659;
    bytes32 internal constant BEST_OF = 0xda00c8b305eda3350956f78c2d14b6cd7d794cadac6d2bb23d4d425abf002313;
    bytes32 internal constant STARTS_ON = 0x2cb1ffb607e726d6e4b375acc63c114b6b9f84d8eae1a2da64cfa6d5de308d5c;
    bytes32 internal constant ENDS_ON = 0xe8fc2097d0de4dbc436cd0a1a3e89e9e7da875cf9d86c99a5ced86b15f5477d6;
    /// The quests level on 1155, the `Intuition.box Quest` atom of spec ADR 0123.
    bytes32 internal constant MAINNET_COLLECTION = 0x70e9055f0120aafbcea9d002f814de8b2bfdd45440a7b1c4497e8f0d39cb9f6c;
    /// The canonical Delegation Framework v1.3.0 DelegationManager, the same on 13579 and 1155.
    address internal constant MANAGER = 0xdb9B1e94B5b69Df7e401DDbedE43491141047dB3;
    uint64 internal constant OPENS = 3 days;
    uint64 internal constant CLOSES = 1 days;

    DeployQuestVoteEnforcer internal script;
    uint256 internal key;
    address internal deployer;
    bytes32 internal dao;
    bytes32 internal subdomainOf;
    /// The mainnet Safe's signers, as `SAFE_SIGNER_ADDRESSES` lists them (spec ADR 0131).
    address[] internal safeSigners;
    address internal safe = makeAddr("safe");
    address internal admin1 = makeAddr("questAdmin1");
    address internal admin2 = makeAddr("questAdmin2");

    function setUp() public {
        string memory rpc = vm.envOr("INTUITION_TESTNET_RPC", string(""));
        if (bytes(rpc).length == 0) {
            vm.skip(true);
            return;
        }
        uint256 forkBlock = vm.envOr("INTUITION_FORK_BLOCK", uint256(0));
        if (forkBlock == 0) vm.createSelectFork(rpc);
        else vm.createSelectFork(rpc, forkBlock);
        script = new DeployQuestVoteEnforcer();
        (deployer, key) = makeAddrAndKey("deployer");
        safeSigners.push(makeAddr("signer1"));
        safeSigners.push(makeAddr("signer2"));
        safeSigners.push(makeAddr("signer3"));

        // Fork state only: a `(DAO, of, intuition.box)` triple of fixture atoms.
        address fixtures = makeAddr("fixtureCreator");
        vm.deal(fixtures, 10 ether);
        dao = _triple(
            fixtures,
            _atom(fixtures, "deploy-quest-vote-enforcer-fork-fixture: DAO"),
            _atom(fixtures, "deploy-quest-vote-enforcer-fork-fixture: of"),
            _atom(fixtures, "deploy-quest-vote-enforcer-fork-fixture: intuition.box")
        );
        subdomainOf = _atom(fixtures, "deploy-quest-vote-enforcer-fork-fixture: is subdomain of");
    }

    function _atom(address creator, string memory data) internal returns (bytes32 id) {
        id = VAULT.calculateAtomId(bytes(data));
        if (VAULT.isTermCreated(id)) return id;
        uint256 cost = VAULT.getAtomCost();
        bytes[] memory datas = new bytes[](1);
        datas[0] = bytes(data);
        uint256[] memory assets = new uint256[](1);
        assets[0] = cost;
        vm.prank(creator);
        VAULT.createAtoms{value: cost}(datas, assets);
    }

    function _triple(address creator, bytes32 s, bytes32 p, bytes32 o) internal returns (bytes32 id) {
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
        vm.prank(creator);
        VAULT.createTriples{value: cost}(ss, ps, os, assets);
    }

    function _config() internal view returns (QuestVoteEnforcer.Config memory) {
        return QuestVoteEnforcer.Config({
            multiVault: VAULT,
            delegationManager: IDelegationManager(MANAGER),
            daoId: dao,
            collectionId: COLLECTION,
            bestOfId: BEST_OF,
            subdomainOfId: subdomainOf,
            startsOnId: STARTS_ON,
            endsOnId: ENDS_ON,
            delegateOpens: OPENS,
            delegateCloses: CLOSES
        });
    }

    function _admins() internal view returns (address[] memory list) {
        list = new address[](2);
        list[0] = admin1;
        list[1] = admin2;
    }

    function _implementationOf(address proxy) internal view returns (address) {
        return address(uint160(uint256(vm.load(proxy, ERC1967Utils.IMPLEMENTATION_SLOT))));
    }

    function test_Deploy_SetsEveryParameter() public {
        DeployQuestVoteEnforcer.Deployment memory d = script.deploy(key, 13579, _config(), safe, safeSigners, _admins());
        QuestVoteEnforcer e = d.enforcer;
        assertEq(address(e.MULTI_VAULT()), address(VAULT));
        assertEq(address(e.DELEGATION_MANAGER()), MANAGER);
        assertEq(e.DAO_ID(), dao);
        assertEq(e.COLLECTION_ID(), COLLECTION);
        assertEq(e.BEST_OF_ID(), BEST_OF);
        assertEq(e.SUBDOMAIN_OF_ID(), subdomainOf);
        assertEq(e.STARTS_ON_ID(), STARTS_ON);
        assertEq(e.ENDS_ON_ID(), ENDS_ON);
        assertEq(e.DELEGATE_OPENS(), OPENS);
        assertEq(e.DELEGATE_CLOSES(), CLOSES);
        assertEq(e.owner(), safe, "the Safe does not keep the admin list");
        assertEq(e.timelock(), address(d.timelock));
        assertEq(e.pauser(), safe);
        assertFalse(e.paused());
        assertTrue(e.isAdmin(admin1) && e.isAdmin(admin2));
        assertEq(_implementationOf(address(e)), address(d.implementation), "proxy points elsewhere");
    }

    /// The implementation holds no state and can never be initialized (spec ADR 0110).
    function test_Deploy_LeavesTheImplementationUninitializable() public {
        DeployQuestVoteEnforcer.Deployment memory d = script.deploy(key, 13579, _config(), safe, safeSigners, _admins());
        QuestVoteEnforcer.Config memory c = _config();
        address[] memory a = _admins();
        assertEq(d.implementation.owner(), address(0));
        vm.expectRevert(Initializable.InvalidInitialization.selector);
        d.implementation.initialize(c, safe, address(d.timelock), safe, a);
    }

    /// No delay at the launch (spec ADR 0132); the Safe proposes, cancels and executes; nobody but
    /// the Timelock administers it, and the deploying key keeps no role (spec ADRs 0110, 0119).
    function test_Deploy_TheTimelockStartsWithNoDelayAndOnlyTheSafeDrivesIt() public {
        TimelockController t = script.deploy(key, 13579, _config(), safe, safeSigners, _admins()).timelock;
        assertEq(t.getMinDelay(), 0);
        assertTrue(t.hasRole(t.PROPOSER_ROLE(), safe));
        assertTrue(t.hasRole(t.CANCELLER_ROLE(), safe));
        assertTrue(t.hasRole(t.EXECUTOR_ROLE(), safe));
        assertTrue(t.hasRole(t.DEFAULT_ADMIN_ROLE(), address(t)));
        assertFalse(t.hasRole(t.DEFAULT_ADMIN_ROLE(), safe));
        assertFalse(t.hasRole(t.EXECUTOR_ROLE(), address(0)), "anyone may execute");
        bytes32[4] memory roles = [t.DEFAULT_ADMIN_ROLE(), t.PROPOSER_ROLE(), t.CANCELLER_ROLE(), t.EXECUTOR_ROLE()];
        for (uint256 i; i < roles.length; ++i) {
            assertFalse(t.hasRole(roles[i], deployer), "the deployer kept a role");
        }
    }

    /// `run` reads every value from the environment (the only test here that sets variables), on
    /// the mainnet path, where it also reads the Safe's signers.
    function test_Run_ReadsEveryValueFromTheEnvironment() public {
        vm.chainId(1155);
        address daoSafe = address(new SafeMock(1, safeSigners));
        vm.setEnv("DEPLOYER_PRIVATE_KEY", vm.toString(key));
        vm.setEnv("EXPECTED_CHAIN_ID", "1155");
        vm.setEnv("MULTIVAULT_ADDRESS", vm.toString(address(VAULT)));
        vm.setEnv("DAO_TERM_ID", vm.toString(dao));
        vm.setEnv("COLLECTION_TERM_ID", vm.toString(COLLECTION));
        vm.setEnv("BEST_OF_TERM_ID", vm.toString(BEST_OF));
        vm.setEnv("SUBDOMAIN_OF_TERM_ID", vm.toString(subdomainOf));
        vm.setEnv("STARTS_ON_TERM_ID", vm.toString(STARTS_ON));
        vm.setEnv("ENDS_ON_TERM_ID", vm.toString(ENDS_ON));
        vm.setEnv("SAFE_ADDRESS", vm.toString(daoSafe));
        vm.setEnv(
            "SAFE_SIGNER_ADDRESSES",
            string.concat(
                vm.toString(safeSigners[0]), ",", vm.toString(safeSigners[1]), ",", vm.toString(safeSigners[2])
            )
        );
        vm.setEnv("QUEST_ADMIN_ADDRESSES", string.concat(vm.toString(admin1), ",", vm.toString(admin2)));
        DeployQuestVoteEnforcer.Deployment memory d = script.run();
        QuestVoteEnforcer e = d.enforcer;
        assertEq(address(e.DELEGATION_MANAGER()), MANAGER, "run does not name the canonical DelegationManager");
        assertEq(e.DELEGATE_OPENS(), OPENS);
        assertEq(e.DELEGATE_CLOSES(), CLOSES);
        assertEq(e.DAO_ID(), dao);
        assertEq(e.SUBDOMAIN_OF_ID(), subdomainOf);
        assertEq(e.STARTS_ON_ID(), STARTS_ON);
        assertEq(e.owner(), daoSafe);
        assertEq(e.pauser(), daoSafe);
        assertTrue(d.timelock.hasRole(d.timelock.PROPOSER_ROLE(), daoSafe));
        assertTrue(e.isAdmin(admin1) && e.isAdmin(admin2));
    }

    /// Testnet has no Safe: a test wallet stands in for it, and no signer is read (spec ADR 0110).
    function test_Deploy_OnTestnetReadsNoSigner() public {
        DeployQuestVoteEnforcer.Deployment memory d = script.deploy(key, 13579, _config(), safe, new address[](0), _admins());
        assertEq(d.enforcer.owner(), safe);
        assertEq(d.enforcer.pauser(), safe);
    }

    function test_RevertWhen_DeployOnAnotherChain() public {
        QuestVoteEnforcer.Config memory c = _config();
        address[] memory a = _admins();
        vm.expectRevert(abi.encodeWithSelector(DeployQuestVoteEnforcer.WrongChain.selector, 1155, 13579));
        script.deploy(key, 1155, c, safe, safeSigners, a);
    }

    /// `run` uses the script's constants: 3 days and 1 day on every chain.
    function test_Script_OffsetsAreThreeDaysAndOneDay() public view {
        assertEq(script.DELEGATE_OPENS(), 3 days);
        assertEq(script.DELEGATE_CLOSES(), 1 days);
    }

    /// The upgrade delay is 0 at the launch on every chain; the Safe raises it later (spec ADR 0132).
    function test_Script_UpgradeDelayStartsAtZero() public view {
        assertEq(script.UPGRADE_DELAY(), 0);
    }

    /// `run` names the canonical DelegationManager, a constant of the script (spec ADR 0122).
    function test_Script_DelegationManagerIsTheCanonicalOne() public view {
        assertEq(script.DELEGATION_MANAGER(), MANAGER);
        assertGt(MANAGER.code.length, 0, "no DelegationManager on the fork");
    }

    /// A chain where the framework is missing: the enforcer would refuse every vote, so the script
    /// stops first.
    function test_RevertWhen_TheDelegationManagerHasNoCode() public {
        vm.etch(MANAGER, "");
        QuestVoteEnforcer.Config memory c = _config();
        address[] memory a = _admins();
        vm.expectRevert(abi.encodeWithSelector(DeployQuestVoteEnforcer.NoCodeAt.selector, MANAGER));
        script.deploy(key, 13579, c, safe, safeSigners, a);
    }

    function test_RevertWhen_VaultHasNoCode() public {
        QuestVoteEnforcer.Config memory c = _config();
        c.multiVault = IMultiVault(makeAddr("noCode"));
        address[] memory a = _admins();
        vm.expectRevert(abi.encodeWithSelector(DeployQuestVoteEnforcer.NoCodeAt.selector, address(c.multiVault)));
        script.deploy(key, 13579, c, safe, safeSigners, a);
    }

    function test_RevertWhen_CollectionIsNotAnAtom() public {
        QuestVoteEnforcer.Config memory c = _config();
        c.collectionId = keccak256("not an atom");
        address[] memory a = _admins();
        vm.expectRevert(
            abi.encodeWithSelector(DeployQuestVoteEnforcer.NotAnAtom.selector, "COLLECTION_TERM_ID", c.collectionId)
        );
        script.deploy(key, 13579, c, safe, safeSigners, a);
    }

    function test_RevertWhen_BestOfIsNotAnAtom() public {
        QuestVoteEnforcer.Config memory c = _config();
        c.bestOfId = keccak256("not an atom");
        address[] memory a = _admins();
        vm.expectRevert(abi.encodeWithSelector(DeployQuestVoteEnforcer.NotAnAtom.selector, "BEST_OF_TERM_ID", c.bestOfId));
        script.deploy(key, 13579, c, safe, safeSigners, a);
    }

    function test_RevertWhen_SubdomainOfIsNotAnAtom() public {
        QuestVoteEnforcer.Config memory c = _config();
        c.subdomainOfId = keccak256("not an atom");
        address[] memory a = _admins();
        vm.expectRevert(
            abi.encodeWithSelector(DeployQuestVoteEnforcer.NotAnAtom.selector, "SUBDOMAIN_OF_TERM_ID", c.subdomainOfId)
        );
        script.deploy(key, 13579, c, safe, safeSigners, a);
    }

    /// A triple id (here the `starts_on` triple of an existing quest) is not an atom.
    function test_RevertWhen_StartsOnIsATriple() public {
        QuestVoteEnforcer.Config memory c = _config();
        c.startsOnId = 0x3c8927e703ba773d07b32ad55defd32eb0ad9b563b0abbcb56a6ed4e1bf6391e;
        address[] memory a = _admins();
        vm.expectRevert(
            abi.encodeWithSelector(DeployQuestVoteEnforcer.NotAnAtom.selector, "STARTS_ON_TERM_ID", c.startsOnId)
        );
        script.deploy(key, 13579, c, safe, safeSigners, a);
    }

    function test_RevertWhen_EndsOnIsNotAnAtom() public {
        QuestVoteEnforcer.Config memory c = _config();
        c.endsOnId = keccak256("not an atom");
        address[] memory a = _admins();
        vm.expectRevert(abi.encodeWithSelector(DeployQuestVoteEnforcer.NotAnAtom.selector, "ENDS_ON_TERM_ID", c.endsOnId));
        script.deploy(key, 13579, c, safe, safeSigners, a);
    }

    function test_RevertWhen_DaoIsNotCreated() public {
        QuestVoteEnforcer.Config memory c = _config();
        c.daoId = keccak256("not a term");
        address[] memory a = _admins();
        vm.expectRevert(abi.encodeWithSelector(DeployQuestVoteEnforcer.NotATriple.selector, "DAO_TERM_ID", c.daoId));
        script.deploy(key, 13579, c, safe, safeSigners, a);
    }

    /// The DAO level is a triple (spec ADR 0112): an atom, even a created one, is refused.
    function test_RevertWhen_DaoIsAnAtom() public {
        QuestVoteEnforcer.Config memory c = _config();
        c.daoId = COLLECTION;
        address[] memory a = _admins();
        vm.expectRevert(abi.encodeWithSelector(DeployQuestVoteEnforcer.NotATriple.selector, "DAO_TERM_ID", c.daoId));
        script.deploy(key, 13579, c, safe, safeSigners, a);
    }

    /// The counter-triple of the DAO, a created term of type 2, is refused.
    function test_RevertWhen_DaoIsACounterTriple() public {
        QuestVoteEnforcer.Config memory c = _config();
        c.daoId = VAULT.getCounterIdFromTripleId(dao);
        assertTrue(VAULT.isTermCreated(c.daoId), "the counter-triple is not created");
        address[] memory a = _admins();
        vm.expectRevert(abi.encodeWithSelector(DeployQuestVoteEnforcer.NotATriple.selector, "DAO_TERM_ID", c.daoId));
        script.deploy(key, 13579, c, safe, safeSigners, a);
    }

    /// On mainnet the Safe must be a contract: a wallet or a typo would take the upgrades and the
    /// pause (spec ADR 0119).
    function test_RevertWhen_TheSafeHasNoCodeOnMainnet() public {
        vm.chainId(1155);
        QuestVoteEnforcer.Config memory c = _config();
        address[] memory a = _admins();
        vm.expectRevert(abi.encodeWithSelector(DeployQuestVoteEnforcer.NoCodeAt.selector, safe));
        script.deploy(key, 1155, c, safe, safeSigners, a);
    }

    /// Code alone does not make a Safe: a wallet upgraded with EIP-7702 has code too. An account
    /// whose code answers no `getThreshold()` is refused (spec ADRs 0110, 0119).
    function test_RevertWhen_TheSafeAnswersNoThresholdOnMainnet() public {
        vm.chainId(1155);
        vm.etch(safe, hex"00");
        QuestVoteEnforcer.Config memory c = _config();
        address[] memory a = _admins();
        vm.expectRevert(abi.encodeWithSelector(DeployQuestVoteEnforcer.NotASafe.selector, safe));
        script.deploy(key, 1155, c, safe, safeSigners, a);
    }

    /// A wallet upgraded with EIP-7702 is refused whatever its delegate answers: here it points at
    /// a Safe-like contract with a threshold of 2, yet the wallet's own key still signs alone.
    function test_RevertWhen_TheSafeIsAWalletUpgradedWithEip7702OnMainnet() public {
        vm.chainId(1155);
        vm.etch(safe, abi.encodePacked(hex"ef0100", address(new SafeMock(2, safeSigners))));
        QuestVoteEnforcer.Config memory c = _config();
        address[] memory a = _admins();
        vm.expectRevert(abi.encodeWithSelector(DeployQuestVoteEnforcer.NotASafe.selector, safe));
        script.deploy(key, 1155, c, safe, safeSigners, a);
    }

    /// Another contract pasted as the Safe, here the MultiVault, is refused.
    function test_RevertWhen_TheSafeIsAnotherContractOnMainnet() public {
        vm.chainId(1155);
        QuestVoteEnforcer.Config memory c = _config();
        address[] memory a = _admins();
        vm.expectRevert(abi.encodeWithSelector(DeployQuestVoteEnforcer.NotASafe.selector, address(VAULT)));
        script.deploy(key, 1155, c, address(VAULT), safeSigners, a);
    }

    /// The DAO's Safe: one signature of three (spec ADR 0131). The script checks who signs, not how
    /// many must, and the Safe keeps the admin list (spec ADR 0133).
    function test_Deploy_OnMainnetWithTheDaosOneOfThreeSafe() public {
        vm.chainId(1155);
        address daoSafe = address(new SafeMock(1, safeSigners));
        DeployQuestVoteEnforcer.Deployment memory d =
            script.deploy(key, 1155, _config(), daoSafe, safeSigners, _admins());
        assertEq(d.enforcer.owner(), daoSafe, "the Safe does not keep the admin list");
        assertEq(d.enforcer.pauser(), daoSafe);
        assertTrue(d.timelock.hasRole(d.timelock.PROPOSER_ROLE(), daoSafe));
        assertTrue(d.timelock.hasRole(d.timelock.CANCELLER_ROLE(), daoSafe));
        assertTrue(d.timelock.hasRole(d.timelock.EXECUTOR_ROLE(), daoSafe));
    }

    /// Once the signers raise the threshold (spec ADR 0131), the same Safe still passes.
    function test_Deploy_OnMainnetWithATwoOfThreeSafe() public {
        vm.chainId(1155);
        address twoOfThree = address(new SafeMock(2, safeSigners));
        DeployQuestVoteEnforcer.Deployment memory d =
            script.deploy(key, 1155, _config(), twoOfThree, safeSigners, _admins());
        assertEq(d.enforcer.owner(), twoOfThree);
        assertEq(d.enforcer.pauser(), twoOfThree);
    }

    /// The environment may list the signers in any order.
    function test_Deploy_OnMainnetTakesTheSignersInAnyOrder() public {
        vm.chainId(1155);
        address daoSafe = address(new SafeMock(1, safeSigners));
        address[] memory reordered = new address[](3);
        reordered[0] = safeSigners[2];
        reordered[1] = safeSigners[0];
        reordered[2] = safeSigners[1];
        assertEq(script.deploy(key, 1155, _config(), daoSafe, reordered, _admins()).enforcer.owner(), daoSafe);
    }

    /// A Safe with another signer in place of one of the three is not the DAO's (spec ADR 0131).
    function test_RevertWhen_TheSafeHasAnotherSignerOnMainnet() public {
        vm.chainId(1155);
        address[] memory others = new address[](3);
        others[0] = safeSigners[0];
        others[1] = safeSigners[1];
        others[2] = makeAddr("stranger");
        address otherSafe = address(new SafeMock(1, others));
        address[] memory expected = safeSigners;
        QuestVoteEnforcer.Config memory c = _config();
        address[] memory a = _admins();
        vm.expectRevert(
            abi.encodeWithSelector(DeployQuestVoteEnforcer.SafeSignersDiffer.selector, otherSafe, expected, others)
        );
        script.deploy(key, 1155, c, otherSafe, expected, a);
    }

    /// Nor is one with a fourth signer, who could act alone at a threshold of one.
    function test_RevertWhen_TheSafeHasAFourthSignerOnMainnet() public {
        vm.chainId(1155);
        address[] memory four = new address[](4);
        for (uint256 i; i < 3; ++i) {
            four[i] = safeSigners[i];
        }
        four[3] = makeAddr("fourth");
        address fourSigners = address(new SafeMock(1, four));
        address[] memory expected = safeSigners;
        QuestVoteEnforcer.Config memory c = _config();
        address[] memory a = _admins();
        vm.expectRevert(
            abi.encodeWithSelector(DeployQuestVoteEnforcer.SafeSignersDiffer.selector, fourSigners, expected, four)
        );
        script.deploy(key, 1155, c, fourSigners, expected, a);
    }

    /// A signer listed twice does not stand for a missing one.
    function test_RevertWhen_TheEnvironmentListsASignerTwiceOnMainnet() public {
        vm.chainId(1155);
        address daoSafe = address(new SafeMock(1, safeSigners));
        address[] memory twice = new address[](3);
        twice[0] = safeSigners[0];
        twice[1] = safeSigners[0];
        twice[2] = safeSigners[1];
        address[] memory actual = safeSigners;
        QuestVoteEnforcer.Config memory c = _config();
        address[] memory a = _admins();
        vm.expectRevert(abi.encodeWithSelector(DeployQuestVoteEnforcer.SafeSignersDiffer.selector, daoSafe, twice, actual));
        script.deploy(key, 1155, c, daoSafe, twice, a);
    }

    /// With no signer given, as when `SAFE_SIGNER_ADDRESSES` is unset, mainnet refuses every Safe.
    function test_RevertWhen_NoSignerIsGivenOnMainnet() public {
        vm.chainId(1155);
        address daoSafe = address(new SafeMock(1, safeSigners));
        address[] memory none = new address[](0);
        address[] memory actual = safeSigners;
        QuestVoteEnforcer.Config memory c = _config();
        address[] memory a = _admins();
        vm.expectRevert(abi.encodeWithSelector(DeployQuestVoteEnforcer.SafeSignersDiffer.selector, daoSafe, none, actual));
        script.deploy(key, 1155, c, daoSafe, none, a);
    }

    /// A module executes through the Safe with no signature (`execTransactionFromModule`), so its
    /// holder would pause and upgrade alone: refused whatever the signers (finding F-1, Trail of
    /// Bits F5a).
    function test_RevertWhen_TheSafeHasAModuleOnMainnet() public {
        vm.chainId(1155);
        SafeMock moduled = new SafeMock(1, safeSigners);
        address module = makeAddr("module");
        moduled.enableModule(module);
        QuestVoteEnforcer.Config memory c = _config();
        address[] memory a = _admins();
        vm.expectRevert(abi.encodeWithSelector(DeployQuestVoteEnforcer.SafeHasModule.selector, address(moduled), module));
        script.deploy(key, 1155, c, address(moduled), safeSigners, a);
    }

    /// L-2 (the secure workflow pass, `contracts/audits/`): on 1155 the script takes every id from
    /// the environment, so a wrong `COLLECTION_TERM_ID` deploys a working enforcer for other quests.
    /// Property: on 1155 the quests level is spec ADR 0123's atom, here refused for the testnet one.
    /// The mainnet ids are to be pinned once the graph script has created them (spec ADR 0134).
    function test_OpenFinding_L2_RefusesAnotherCollectionOnMainnet() public {
        vm.skip(true, "L-2: the mainnet ids are not pinned in the script yet");
        vm.chainId(1155);
        QuestVoteEnforcer.Config memory c = _config();
        assertTrue(c.collectionId != MAINNET_COLLECTION);
        address daoSafe = address(new SafeMock(1, safeSigners));
        address[] memory a = _admins();
        vm.expectRevert();
        script.deploy(key, 1155, c, daoSafe, safeSigners, a);
    }
}

