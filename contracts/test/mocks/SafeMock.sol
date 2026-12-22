// SPDX-License-Identifier: MIT
pragma solidity >=0.8.23 <0.9.0;

/// @notice The views of a Safe 1.3.0 the deploy script reads on mainnet (spec ADRs 0119, 0131), with a
///         threshold and signers fixed at deployment, and the modules a test enables.
contract SafeMock {
    /// @dev Safe's `SENTINEL_MODULES`, which ends its module list.
    address private constant SENTINEL_MODULES = address(0x1);
    uint256 private immutable THRESHOLD;
    address[] private signers;
    address[] private modules;

    /// @param threshold_ The number of signatures a transaction needs.
    /// @param signers_ The Safe's signers.
    constructor(uint256 threshold_, address[] memory signers_) {
        THRESHOLD = threshold_;
        signers = signers_;
    }

    /// @notice Enables a module, as a Safe transaction calling the Safe's own `enableModule` would.
    /// @param module The module, which then executes through the Safe with no signature.
    function enableModule(address module) external {
        modules.push(module);
    }

    /// @notice The number of signatures a transaction needs.
    /// @return threshold The threshold set at deployment.
    function getThreshold() external view returns (uint256 threshold) {
        threshold = THRESHOLD;
    }

    /// @notice The Safe's signers, which Safe calls its owners.
    /// @return owners The signers set at deployment.
    function getOwners() external view returns (address[] memory owners) {
        owners = signers;
    }

    /// @notice A page of the enabled modules, as Safe's `getModulesPaginated` returns one from the
    ///         start of its list.
    /// @param pageSize The most modules to return.
    /// @return array The first `pageSize` modules enabled.
    /// @return next The module after the page, `SENTINEL_MODULES` at the end.
    function getModulesPaginated(address, uint256 pageSize) external view returns (address[] memory array, address next) {
        uint256 count = modules.length < pageSize ? modules.length : pageSize;
        array = new address[](count);
        for (uint256 i; i < count; ++i) {
            array[i] = modules[i];
        }
        next = count < modules.length ? modules[count] : SENTINEL_MODULES;
    }
}
