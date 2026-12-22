// SPDX-License-Identifier: MIT
pragma solidity >=0.8.23 <0.9.0;

/// @notice The two views of a Safe v1.4.1 the deploy script reads on mainnet (spec ADR 0119), with a
///         threshold and signers fixed at deployment.
contract SafeMock {
    uint256 private immutable THRESHOLD;
    address[] private signers;

    /// @param threshold_ The number of signatures a transaction needs.
    /// @param signers_ The Safe's signers.
    constructor(uint256 threshold_, address[] memory signers_) {
        THRESHOLD = threshold_;
        signers = signers_;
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
}
