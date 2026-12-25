// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

contract EnergyOracle is AccessControl {
    bytes32 public constant REPORTER_ROLE = keccak256("REPORTER_ROLE");
    bytes32 public constant MANAGER_ROLE = keccak256("MANAGER_ROLE");

    uint16 public constant BPS_DENOMINATOR = 10000;

    uint256 public requiredConfirmations = 1;

    struct Reading {
        uint256 kWh;
        uint256 tariffVndPerKwh;
        uint256 opexVnd;
        uint16 bankShareBps;
        uint64 reportedAt;
        uint32 confirmations;
        bool finalized;
        bytes32 dataHash;
    }

    mapping(uint256 => Reading) private _readings;

    event ReadingSubmitted(
        uint256 indexed periodId,
        address indexed reporter,
        uint256 kWh,
        uint256 tariffVndPerKwh,
        uint256 opexVnd,
        uint16 bankShareBps,
        uint32 confirmations
    );
    event ReadingFinalized(
        uint256 indexed periodId,
        uint256 grossVnd,
        uint256 netVnd,
        uint256 distributableVnd
    );
    event PendingReset(uint256 indexed periodId);
    event RequiredConfirmationsUpdated(uint256 newValue);

    constructor(address admin) {
        require(admin != address(0), "zero addr");
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(MANAGER_ROLE, admin);
        _grantRole(REPORTER_ROLE, admin);
    }

    function submitReading(
        uint256 periodId,
        uint256 kWh,
        uint256 tariffVndPerKwh,
        uint256 opexVnd,
        uint16 bankShareBps
    ) external onlyRole(REPORTER_ROLE) {
        require(bankShareBps <= BPS_DENOMINATOR, "share > 100%");
        require(kWh > 0 && tariffVndPerKwh > 0, "so lieu rong");

        Reading storage r = _readings[periodId];
        require(!r.finalized, "ky da chot");

        bytes32 h = keccak256(abi.encode(kWh, tariffVndPerKwh, opexVnd, bankShareBps));

        if (r.reportedAt == 0) {
            r.kWh = kWh;
            r.tariffVndPerKwh = tariffVndPerKwh;
            r.opexVnd = opexVnd;
            r.bankShareBps = bankShareBps;
            r.reportedAt = uint64(block.timestamp);
            r.confirmations = 1;
            r.dataHash = h;
        } else {
            require(r.dataHash == h, "so lieu khong khop lan truoc");
            r.confirmations += 1;
        }

        emit ReadingSubmitted(periodId, msg.sender, kWh, tariffVndPerKwh, opexVnd, bankShareBps, r.confirmations);

        if (r.confirmations >= requiredConfirmations) {
            r.finalized = true;
            emit ReadingFinalized(
                periodId,
                grossRevenueVnd(periodId),
                netRevenueVnd(periodId),
                distributableProfitVnd(periodId)
            );
        }
    }

    function setRequiredConfirmations(uint256 n) external onlyRole(MANAGER_ROLE) {
        require(n >= 1, "toi thieu 1");
        requiredConfirmations = n;
        emit RequiredConfirmationsUpdated(n);
    }

    function resetPending(uint256 periodId) external onlyRole(MANAGER_ROLE) {
        require(!_readings[periodId].finalized, "da chot, khong sua duoc");
        delete _readings[periodId];
        emit PendingReset(periodId);
    }

    function getReading(uint256 periodId)
        external
        view
        returns (
            uint256 kWh,
            uint256 tariffVndPerKwh,
            uint256 opexVnd,
            uint16 bankShareBps,
            uint32 confirmations,
            bool finalized
        )
    {
        Reading storage r = _readings[periodId];
        return (r.kWh, r.tariffVndPerKwh, r.opexVnd, r.bankShareBps, r.confirmations, r.finalized);
    }

    function isFinalized(uint256 periodId) external view returns (bool) {
        return _readings[periodId].finalized;
    }

    function grossRevenueVnd(uint256 periodId) public view returns (uint256) {
        Reading storage r = _readings[periodId];
        return r.kWh * r.tariffVndPerKwh;
    }

    function netRevenueVnd(uint256 periodId) public view returns (uint256) {
        uint256 gross = grossRevenueVnd(periodId);
        uint256 opex = _readings[periodId].opexVnd;
        return gross > opex ? gross - opex : 0;
    }

    function distributableProfitVnd(uint256 periodId) public view returns (uint256) {
        return (netRevenueVnd(periodId) * _readings[periodId].bankShareBps) / BPS_DENOMINATOR;
    }
}
