// SPDX-License-Identifier: MIT
pragma solidity >=0.8.23 <0.9.0;

import {Script, console2} from "forge-std/Script.sol";
import {TimelockController} from "@openzeppelin/contracts/governance/TimelockController.sol";

/// @notice Prints the two transactions the DAO's Safe sends to raise the Timelock's delay to 7 days
///         (spec ADR 0132): the first schedules `updateDelay(7 days)` on the Timelock with its
///         current delay, the second executes it once that delay has passed, at once while it is
///         0. Nothing is sent: the signers check each printed `to`, `value` and `data` in the
///         Safe's interface, and the Timelock records both under the printed operation id
///         (`CallScheduled`, `CallExecuted`). From then on every upgrade, and every later change
///         of the delay, waits the 7 days.
contract RaiseUpgradeDelay is Script {
    /// @notice One transaction the Safe sends.
    /// @param to The contract called: the Timelock.
    /// @param value The TRUST sent: none.
    /// @param data The calldata.
    struct SafeTransaction {
        address to;
        uint256 value;
        bytes data;
    }

    /// @notice The Timelock already waits `RAISED_DELAY` or longer.
    error DelayAlreadyRaised(uint256 delay);

    /// @notice The delay the Safe raises the Timelock's to (spec ADR 0132).
    uint256 public constant RAISED_DELAY = 7 days;

    /// @notice Reads `TIMELOCK_ADDRESS` and prints the two transactions and the operation id.
    /// @return schedule The first transaction.
    /// @return execute The second.
    function run() external view returns (SafeTransaction memory schedule, SafeTransaction memory execute) {
        // vm.envAddress reverts when the variable is unset.
        TimelockController timelock = TimelockController(payable(vm.envAddress("TIMELOCK_ADDRESS")));
        (schedule, execute) = transactions(timelock);
        console2.log("chain id", block.chainid);
        console2.log("TimelockController", address(timelock));
        console2.log("current delay (s)", timelock.getMinDelay());
        console2.log("operation id");
        console2.logBytes32(operationId(timelock));
        console2.log("1. schedule, to", schedule.to);
        console2.log("   value", schedule.value);
        console2.log("   data");
        console2.logBytes(schedule.data);
        console2.log("2. execute, once the current delay has passed, to", execute.to);
        console2.log("   value", execute.value);
        console2.log("   data");
        console2.logBytes(execute.data);
    }

    /// @notice The two transactions that raise `timelock`'s delay to `RAISED_DELAY`.
    /// @param timelock The enforcer's Timelock.
    /// @return schedule Schedules `updateDelay(RAISED_DELAY)` on the Timelock with its current
    ///         delay, the shortest it accepts.
    /// @return execute Executes it.
    function transactions(TimelockController timelock)
        public
        view
        returns (SafeTransaction memory schedule, SafeTransaction memory execute)
    {
        uint256 delay = timelock.getMinDelay();
        if (delay >= RAISED_DELAY) revert DelayAlreadyRaised(delay);
        bytes memory raise = _raise();
        schedule = SafeTransaction({
            to: address(timelock),
            value: 0,
            data: abi.encodeCall(
                TimelockController.schedule, (address(timelock), 0, raise, bytes32(0), bytes32(0), delay)
            )
        });
        execute = SafeTransaction({
            to: address(timelock),
            value: 0,
            data: abi.encodeCall(TimelockController.execute, (address(timelock), 0, raise, bytes32(0), bytes32(0)))
        });
    }

    /// @notice The id the Timelock records the raise under, read from the Timelock itself.
    /// @param timelock The enforcer's Timelock.
    /// @return id The operation id of `updateDelay(RAISED_DELAY)`, with no predecessor and a zero salt.
    function operationId(TimelockController timelock) public pure returns (bytes32 id) {
        id = timelock.hashOperation(address(timelock), 0, _raise(), bytes32(0), bytes32(0));
    }

    /// @dev The call the Timelock makes on itself.
    function _raise() private pure returns (bytes memory) {
        return abi.encodeCall(TimelockController.updateDelay, (RAISED_DELAY));
    }
}
