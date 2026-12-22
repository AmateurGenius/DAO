// SPDX-License-Identifier: MIT
pragma solidity >=0.8.23 <0.9.0;

import {Script, console2} from "forge-std/Script.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
import {TimelockController} from "@openzeppelin/contracts/governance/TimelockController.sol";
import {IDelegationManager} from "@delegation-framework/interfaces/IDelegationManager.sol";

import {QuestVoteEnforcer} from "../src/QuestVoteEnforcer.sol";
import {IMultiVault} from "../src/interfaces/IMultiVault.sol";

/// @notice The views of a Safe 1.3.0, the DAO's (spec ADR 0131), the script reads on mainnet.
interface ISafe {
    /// @notice The number of signatures a Safe transaction needs.
    /// @return threshold The Safe's threshold.
    function getThreshold() external view returns (uint256 threshold);

    /// @notice The Safe's signers, which Safe calls its owners. A Safe never lists one twice.
    /// @return owners The signers' addresses.
    function getOwners() external view returns (address[] memory owners);

    /// @notice A page of the modules enabled on the Safe; each executes through it with no signature.
    /// @param start `address(0x1)` for the first page, else the module to start after.
    /// @param pageSize The most modules to return.
    /// @return array The page's modules.
    /// @return next Where the next page starts, `address(0x1)` at the end.
    function getModulesPaginated(address start, uint256 pageSize)
        external
        view
        returns (address[] memory array, address next);
}

/// @notice Deploys `QuestVoteEnforcer` behind its proxy and its Timelock (spec ADRs 0005, 0008,
///         0110, 0119), in three transactions: the implementation; a `TimelockController` whose
///         delay starts at 0 (spec ADR 0132), whose only proposer, canceller and executor is the
///         DAO's Safe and which administers itself; then the ERC-1967 proxy, whose deployment runs `initialize`, so
///         nobody can initialize it first. The Safe is also the pauser, and the owner who keeps the
///         admin list (spec ADR 0133). Every key, address and term
///         id comes from the environment (`contracts/.env.example`); a missing variable or a failed
///         guard stops the script before anything is broadcast, since forge simulates every
///         transaction first. The six terms must already exist on the vault: no id is invented
///         here. The offsets (spec ADR 0008), the delay (spec ADR 0132) and the DelegationManager
///         (spec ADR 0122) are the same on every chain, so they are constants, not inputs.
contract DeployQuestVoteEnforcer is Script {
    /// @notice The contracts one deployment creates.
    /// @param enforcer The proxy, typed as the enforcer: the address every delegation names.
    /// @param implementation The implementation the proxy points to.
    /// @param timelock The only account that may upgrade the proxy.
    struct Deployment {
        QuestVoteEnforcer enforcer;
        QuestVoteEnforcer implementation;
        TimelockController timelock;
    }

    /// @notice The RPC's chain is not `EXPECTED_CHAIN_ID`.
    error WrongChain(uint256 expected, uint256 actual);
    /// @notice `MULTIVAULT_ADDRESS`, the DelegationManager, or `SAFE_ADDRESS` on mainnet, holds no
    ///         code on this chain.
    error NoCodeAt(address account);
    /// @notice A deployment term id is not a created atom on the vault.
    error NotAnAtom(string name, bytes32 termId);
    /// @notice A deployment term id is not a created triple on the vault (an atom, a counter-triple
    ///         or an unknown id).
    error NotATriple(string name, bytes32 termId);
    /// @notice `SAFE_ADDRESS` on mainnet is a wallet upgraded with EIP-7702, whatever its delegate
    ///         answers, or holds code that does not answer `getThreshold()` as a Safe does.
    error NotASafe(address account);
    /// @notice `SAFE_ADDRESS` on mainnet has other signers than `SAFE_SIGNER_ADDRESSES` (spec ADR 0131).
    error SafeSignersDiffer(address safe, address[] expected, address[] signers);
    /// @notice `SAFE_ADDRESS` on mainnet has a module enabled, which acts through it with no signature.
    error SafeHasModule(address safe, address module);

    /// @notice `DELEGATE_OPENS` on every chain (spec ADR 0008).
    uint64 public constant DELEGATE_OPENS = 3 days;
    /// @notice `DELEGATE_CLOSES` on every chain (spec ADR 0008).
    uint64 public constant DELEGATE_CLOSES = 1 days;
    /// @notice The Timelock's delay at the launch, on every chain: 0, so an upgrade lands as soon as
    ///         the Safe executes it, until the Safe raises the delay to 7 days with the two
    ///         transactions `RaiseUpgradeDelay` prints (spec ADR 0132).
    uint256 public constant UPGRADE_DELAY = 0;
    /// @notice The Delegation Framework v1.3.0 DelegationManager, the only caller of the enforcer's
    ///         hook (spec ADR 0122), at its canonical CREATE2 address on 13579 and 1155.
    address public constant DELEGATION_MANAGER = 0xdb9B1e94B5b69Df7e401DDbedE43491141047dB3;
    /// @notice Intuition mainnet, where the Safe must be a deployed Safe (spec ADR 0119).
    uint256 public constant MAINNET_CHAIN_ID = 1155;
    /// @dev Safe's `SENTINEL_MODULES`: a page of modules starting there is the first.
    address private constant SENTINEL_MODULES = address(0x1);
    /// @dev Where a Safe 1.3.0 keeps its singleton (slot 0), its guard
    ///      (`keccak256("guard_manager.guard.address")`) and its fallback handler
    ///      (`keccak256("fallback_manager.handler.address")`), read on the DAO's Safe on 2026-12-22.
    bytes32 private constant SINGLETON_SLOT = bytes32(0);
    bytes32 private constant GUARD_SLOT = 0x4a204f620c8c5ccdca3fd54d003badd85ba500436a431f0cbda4f558c93c34c8;
    bytes32 private constant FALLBACK_HANDLER_SLOT = 0x6c9a6c4a39284e37ed1cf53d337577d14212a4870fb976a4366c693b939918d5;
    /// @dev `getVaultType` of a triple, as opposed to an atom (0) or a counter-triple (2).
    uint8 private constant VAULT_TYPE_TRIPLE = 1;

    /// @notice Reads the environment and deploys the implementation, the Timelock and the proxy.
    /// @return deployment The contracts deployed.
    function run() external returns (Deployment memory deployment) {
        // vm.env* reverts when a variable is unset: the loud failure security.md asks for.
        QuestVoteEnforcer.Config memory config = QuestVoteEnforcer.Config({
            multiVault: IMultiVault(vm.envAddress("MULTIVAULT_ADDRESS")),
            delegationManager: IDelegationManager(DELEGATION_MANAGER),
            daoId: vm.envBytes32("DAO_TERM_ID"),
            collectionId: vm.envBytes32("COLLECTION_TERM_ID"),
            bestOfId: vm.envBytes32("BEST_OF_TERM_ID"),
            subdomainOfId: vm.envBytes32("SUBDOMAIN_OF_TERM_ID"),
            startsOnId: vm.envBytes32("STARTS_ON_TERM_ID"),
            endsOnId: vm.envBytes32("ENDS_ON_TERM_ID"),
            delegateOpens: DELEGATE_OPENS,
            delegateCloses: DELEGATE_CLOSES
        });
        deployment = deploy(
            vm.envUint("DEPLOYER_PRIVATE_KEY"),
            vm.envUint("EXPECTED_CHAIN_ID"),
            config,
            vm.envAddress("SAFE_ADDRESS"),
            // Testnet has no Safe, so no signer to check: unset, the list is empty, which mainnet refuses.
            vm.envOr("SAFE_SIGNER_ADDRESSES", ",", new address[](0)),
            vm.envAddress("QUEST_ADMIN_ADDRESSES", ",")
        );
    }

    /// @notice Checks the parameters against the chain, then deploys the implementation, the
    ///         Timelock and the initialized proxy.
    /// @param deployerKey The deploying account's private key; the account holds no role afterwards.
    /// @param expectedChainId The chain the deployment must land on (13579 or 1155).
    /// @param config The enforcer's settings (`run` sets the offsets and the DelegationManager to the
    ///        constants).
    /// @param safe The DAO's Safe: the enforcer's owner, who keeps the admin list (spec ADR 0133), the
    ///        Timelock's proposer, canceller and executor, and the pauser. On mainnet a Safe whose
    ///        signers are exactly `safeSigners` and which has no module, at any threshold (spec ADR
    ///        0131); on testnet, which has no Safe, a test wallet (spec ADR 0110).
    /// @param safeSigners The Safe's signers, in any order; read on mainnet only.
    /// @param admins The quest admin wallets listed from the start.
    /// @return deployment The contracts deployed.
    function deploy(
        uint256 deployerKey,
        uint256 expectedChainId,
        QuestVoteEnforcer.Config memory config,
        address safe,
        address[] memory safeSigners,
        address[] memory admins
    ) public returns (Deployment memory deployment) {
        if (block.chainid != expectedChainId) revert WrongChain(expectedChainId, block.chainid);
        IMultiVault vault = config.multiVault;
        if (address(vault).code.length == 0) revert NoCodeAt(address(vault));
        // `isAtom` also refuses triple ids and unknown ids.
        if (!vault.isAtom(config.collectionId)) revert NotAnAtom("COLLECTION_TERM_ID", config.collectionId);
        if (!vault.isAtom(config.bestOfId)) revert NotAnAtom("BEST_OF_TERM_ID", config.bestOfId);
        if (!vault.isAtom(config.subdomainOfId)) revert NotAnAtom("SUBDOMAIN_OF_TERM_ID", config.subdomainOfId);
        if (!vault.isAtom(config.startsOnId)) revert NotAnAtom("STARTS_ON_TERM_ID", config.startsOnId);
        if (!vault.isAtom(config.endsOnId)) revert NotAnAtom("ENDS_ON_TERM_ID", config.endsOnId);
        // `getVaultType` reverts on an unknown id, so it is read only once the term exists.
        if (!vault.isTermCreated(config.daoId) || vault.getVaultType(config.daoId) != VAULT_TYPE_TRIPLE) {
            revert NotATriple("DAO_TERM_ID", config.daoId);
        }
        // Without the framework on this chain, the enforcer would refuse every vote (spec ADR 0122).
        address manager = address(config.delegationManager);
        if (manager.code.length == 0) revert NoCodeAt(manager);
        // A typo, a wallet, another Safe or a module would hand the admin list, the upgrades and the
        // pause to someone else. Testnet has no Safe contracts (spec ADR 0110).
        if (block.chainid == MAINNET_CHAIN_ID) _checkSafe(safe, safeSigners);

        address[] memory safes = new address[](1);
        safes[0] = safe;
        vm.startBroadcast(deployerKey);
        deployment.implementation = new QuestVoteEnforcer();
        // No admin: the Timelock alone grants roles and changes its delay, through its own delay.
        deployment.timelock = new TimelockController(UPGRADE_DELAY, safes, safes, address(0));
        bytes memory initData =
            abi.encodeCall(QuestVoteEnforcer.initialize, (config, safe, address(deployment.timelock), safe, admins));
        deployment.enforcer =
            QuestVoteEnforcer(address(new ERC1967Proxy(address(deployment.implementation), initData)));
        vm.stopBroadcast();

        console2.log("chain id", block.chainid);
        console2.log("QuestVoteEnforcer (proxy)", address(deployment.enforcer));
        console2.log("implementation", address(deployment.implementation));
        console2.log("TimelockController", address(deployment.timelock));
        console2.log("upgrade delay (s)", UPGRADE_DELAY);
        console2.log("Safe (proposer, canceller, executor)", safe);
        if (block.chainid == MAINNET_CHAIN_ID) {
            console2.log("Safe threshold", ISafe(safe).getThreshold());
            address[] memory signers = ISafe(safe).getOwners();
            for (uint256 i; i < signers.length; ++i) {
                console2.log("Safe signer", signers[i]);
            }
            console2.log("Safe modules: none");
            console2.log("Safe singleton", _addressAt(safe, SINGLETON_SLOT));
            console2.log("Safe guard", _addressAt(safe, GUARD_SLOT));
            console2.log("Safe fallback handler", _addressAt(safe, FALLBACK_HANDLER_SLOT));
        }
        console2.log("pauser", deployment.enforcer.pauser());
        console2.log("DAO id");
        console2.logBytes32(deployment.enforcer.DAO_ID());
        console2.log("is subdomain of id");
        console2.logBytes32(deployment.enforcer.SUBDOMAIN_OF_ID());
        console2.log("MultiVault", address(vault));
        console2.log("DelegationManager", address(deployment.enforcer.DELEGATION_MANAGER()));
        console2.log("owner (keeps the admin list)", deployment.enforcer.owner());
        for (uint256 i; i < admins.length; ++i) {
            console2.log("admin", admins[i]);
        }
    }

    /// @dev Code alone does not make a Safe: a wallet upgraded with EIP-7702 has code too, its
    ///      delegation designator (`0xef0100` and the delegate's address, 23 bytes), and its own key
    ///      still signs alone whatever the delegate answers. The threshold is read with a low-level
    ///      call, so an account whose code answers nothing, or not one word, is refused with
    ///      `NotASafe` instead of reverting in the decoder. Then the signers must be `expected`,
    ///      whatever the threshold (spec ADR 0131), and no module may be enabled: a module
    ///      executes through the Safe with no signature (SECURITY_REVIEW F-1).
    function _checkSafe(address safe, address[] memory expected) private view {
        bytes memory code = safe.code;
        if (code.length == 0) revert NoCodeAt(safe);
        if (code.length == 23 && code[0] == 0xef && code[1] == 0x01 && code[2] == 0x00) revert NotASafe(safe);
        (bool answered, bytes memory answer) = safe.staticcall(abi.encodeCall(ISafe.getThreshold, ()));
        if (!answered || answer.length != 32) revert NotASafe(safe);
        address[] memory signers = ISafe(safe).getOwners();
        if (!_sameSigners(signers, expected)) revert SafeSignersDiffer(safe, expected, signers);
        (address[] memory modules,) = ISafe(safe).getModulesPaginated(SENTINEL_MODULES, 1);
        if (modules.length != 0) revert SafeHasModule(safe, modules[0]);
    }

    /// @dev True when `expected` names exactly the Safe's signers, in any order. A Safe never lists
    ///      a signer twice, so with equal lengths, every signer found in `expected` means the same
    ///      accounts, each once; a duplicate in `expected` leaves a signer unfound.
    function _sameSigners(address[] memory signers, address[] memory expected) private pure returns (bool) {
        if (signers.length != expected.length) return false;
        for (uint256 i; i < signers.length; ++i) {
            bool found;
            for (uint256 j; j < expected.length && !found; ++j) {
                found = signers[i] == expected[j];
            }
            if (!found) return false;
        }
        return true;
    }

    /// @dev The address in `slot` of `account`'s storage.
    function _addressAt(address account, bytes32 slot) private view returns (address) {
        return address(uint160(uint256(vm.load(account, slot))));
    }
}
