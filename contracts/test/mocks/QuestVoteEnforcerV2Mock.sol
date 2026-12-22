// SPDX-License-Identifier: MIT
pragma solidity >=0.8.23 <0.9.0;

import {QuestVoteEnforcer} from "../../src/QuestVoteEnforcer.sol";

/// @notice A later version of the enforcer for the upgrade tests (spec ADR 0110): the same storage
///         and rules, and one new view to tell it apart. A real version appends its new state to
///         `QuestVoteEnforcerStorage` (spec ADR 0114).
contract QuestVoteEnforcerV2Mock is QuestVoteEnforcer {
    /// @notice Which version runs behind the proxy.
    /// @return version_ Always 2.
    function version() external pure returns (uint256 version_) {
        version_ = 2;
    }
}
