// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ProfitDistributor} from "./ProfitDistributor.sol";
import {EnergyOracle} from "./oracle/EnergyOracle.sol";

contract ProfitDistributorOracle is ProfitDistributor {
    EnergyOracle public immutable energyOracle;

    mapping(uint256 => bool) public oraclePeriodUsed;
    mapping(uint256 => uint256) public distributionPeriod;

    event DistributionFromOracle(
        uint256 indexed periodId,
        uint256 indexed distributionId,
        uint256 grossVnd,
        uint256 netVnd,
        uint256 distributableVnd
    );

    constructor(address projectToken_, address payoutToken_, address oracle_, address admin)
        ProfitDistributor(projectToken_, payoutToken_, admin)
    {
        require(oracle_ != address(0), "zero oracle");
        energyOracle = EnergyOracle(oracle_);
    }

    function previewDistributableFromOracle(uint256 periodId) external view returns (uint256) {
        if (!energyOracle.isFinalized(periodId)) return 0;
        return energyOracle.distributableProfitVnd(periodId);
    }

    function createDistributionFromOracle(uint256 periodId)
        external
        onlyRole(DISTRIBUTOR_ROLE)
        returns (uint256 id)
    {
        require(!oraclePeriodUsed[periodId], "ky da tao dot chia");
        require(energyOracle.isFinalized(periodId), "oracle chua chot ky nay");

        uint256 amount = energyOracle.distributableProfitVnd(periodId);
        require(amount > 0, "loi nhuan chia = 0");

        oraclePeriodUsed[periodId] = true;

        string memory label = string.concat("ENERGY-", _uintToString(periodId));
        id = createDistribution(amount, label);
        distributionPeriod[id] = periodId;

        emit DistributionFromOracle(
            periodId,
            id,
            energyOracle.grossRevenueVnd(periodId),
            energyOracle.netRevenueVnd(periodId),
            amount
        );
    }

    function _uintToString(uint256 v) internal pure returns (string memory) {
        if (v == 0) return "0";
        uint256 digits;
        uint256 tmp = v;
        while (tmp != 0) {
            digits++;
            tmp /= 10;
        }
        bytes memory buffer = new bytes(digits);
        while (v != 0) {
            digits -= 1;
            buffer[digits] = bytes1(uint8(48 + (v % 10)));
            v /= 10;
        }
        return string(buffer);
    }
}
