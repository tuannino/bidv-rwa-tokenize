// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {ProjectToken} from "./tokens/ProjectToken.sol";

interface IProfitDistributorErrors {
    error DistributionClosed(uint256 id);
}

contract ProfitDistributor is AccessControl, ReentrancyGuard {
    using SafeERC20 for IERC20;

    bytes32 public constant DISTRIBUTOR_ROLE = keccak256("DISTRIBUTOR_ROLE");

    ProjectToken public immutable projectToken;
    IERC20 public immutable payoutToken;

    uint256 public claimWindow = 180 days;

    uint256 public totalReserved;

    struct Distribution {
        uint256 snapshotId;
        uint256 amount;
        uint256 supplyAtSnapshot;
        uint256 claimed;
        uint64 createdAt;
        string period;
        uint64 claimDeadline;
        bool closed;
    }

    Distribution[] public distributions;
    mapping(uint256 => mapping(address => bool)) public hasClaimed;
    mapping(bytes32 => uint256) private _periodIdPlusOne;

    event DistributionCreated(
        uint256 indexed id,
        uint256 indexed snapshotId,
        uint256 amount,
        uint256 supplyAtSnapshot,
        string period
    );
    event Claimed(uint256 indexed id, address indexed account, uint256 amount);
    event ClaimWindowUpdated(uint256 newWindow);
    event DistributionClosed(uint256 indexed id, uint256 releasedAmount);

    error ClaimWindowEnded(uint256 id, uint256 deadline);
    error DistributionOverdrawn(uint256 id, uint256 requested, uint256 remaining);
    error EmptyPeriod();
    error DuplicatePeriod(string period);
    error NothingToDistribute();

    constructor(address projectToken_, address payoutToken_, address admin) {
        require(projectToken_ != address(0) && payoutToken_ != address(0) && admin != address(0), "zero addr");
        projectToken = ProjectToken(projectToken_);
        payoutToken = IERC20(payoutToken_);
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(DISTRIBUTOR_ROLE, admin);
    }

    function distributionsCount() external view returns (uint256) {
        return distributions.length;
    }

    function setClaimWindow(uint256 newWindow) external onlyRole(DEFAULT_ADMIN_ROLE) {
        claimWindow = newWindow;
        emit ClaimWindowUpdated(newWindow);
    }

    function unallocatedBalance() public view returns (uint256) {
        uint256 balance = payoutToken.balanceOf(address(this));
        return balance > totalReserved ? balance - totalReserved : 0;
    }

    function distributionIdOfPeriod(string calldata period) external view returns (bool exists, uint256 id) {
        uint256 stored = _periodIdPlusOne[keccak256(bytes(period))];
        if (stored == 0) return (false, 0);
        return (true, stored - 1);
    }

    function createDistributionFromPool(string calldata period)
        external
        onlyRole(DISTRIBUTOR_ROLE)
        nonReentrant
        returns (uint256 id)
    {
        if (bytes(period).length == 0) revert EmptyPeriod();
        bytes32 key = keccak256(bytes(period));
        if (_periodIdPlusOne[key] != 0) revert DuplicatePeriod(period);
        uint256 amount = unallocatedBalance();
        if (amount == 0) revert NothingToDistribute();

        id = _newDistribution(amount, period);
        _periodIdPlusOne[key] = id + 1;
    }

    function createDistribution(uint256 amount, string memory period)
        public
        onlyRole(DISTRIBUTOR_ROLE)
        nonReentrant
        returns (uint256 id)
    {
        require(amount > 0, "amount = 0");
        payoutToken.safeTransferFrom(msg.sender, address(this), amount);
        id = _newDistribution(amount, period);
    }

    function _newDistribution(uint256 amount, string memory period) internal returns (uint256 id) {
        uint256 snapId = projectToken.snapshot();
        uint256 supply = projectToken.totalSupplyAt(snapId);
        require(supply > 0, "khong co WPT dang luu hanh");

        id = distributions.length;
        distributions.push(
            Distribution({
                snapshotId: snapId,
                amount: amount,
                supplyAtSnapshot: supply,
                claimed: 0,
                createdAt: uint64(block.timestamp),
                period: period,
                claimDeadline: uint64(block.timestamp + claimWindow),
                closed: false
            })
        );
        totalReserved += amount;

        emit DistributionCreated(id, snapId, amount, supply, period);
    }

    function entitlementOf(uint256 id, address account) public view returns (uint256) {
        Distribution storage d = distributions[id];
        if (d.supplyAtSnapshot == 0) return 0;
        uint256 bal = projectToken.balanceOfAt(account, d.snapshotId);
        return (d.amount * bal) / d.supplyAtSnapshot;
    }

    function previewClaim(uint256 id, address account) public view returns (uint256) {
        if (hasClaimed[id][account]) return 0;
        return entitlementOf(id, account);
    }

    function claim(uint256 id) external nonReentrant returns (uint256) {
        return _claim(id, msg.sender);
    }

    function claimMany(uint256[] calldata ids) external nonReentrant returns (uint256 total) {
        for (uint256 i = 0; i < ids.length; i++) {
            total += _claim(ids[i], msg.sender);
        }
    }

    function distributeTo(uint256 id, address[] calldata accounts)
        external
        onlyRole(DISTRIBUTOR_ROLE)
        nonReentrant
    {
        for (uint256 i = 0; i < accounts.length; i++) {
            _claim(id, accounts[i]);
        }
    }

    function _claim(uint256 id, address account) internal returns (uint256 amount) {
        require(id < distributions.length, "ky khong ton tai");
        Distribution storage d = distributions[id];
        if (d.closed) revert IProfitDistributorErrors.DistributionClosed(id);
        if (block.timestamp >= d.claimDeadline) revert ClaimWindowEnded(id, d.claimDeadline);
        if (hasClaimed[id][account]) return 0;

        amount = entitlementOf(id, account);
        if (d.claimed + amount > d.amount) {
            revert DistributionOverdrawn(id, amount, d.amount - d.claimed);
        }
        hasClaimed[id][account] = true;

        if (amount > 0) {
            d.claimed += amount;
            totalReserved -= amount;
            payoutToken.safeTransfer(account, amount);
            emit Claimed(id, account, amount);
        }
    }

    function closeDistribution(uint256 id) external onlyRole(DEFAULT_ADMIN_ROLE) nonReentrant {
        require(id < distributions.length, "ky khong ton tai");
        Distribution storage d = distributions[id];
        if (d.closed) revert IProfitDistributorErrors.DistributionClosed(id);
        require(block.timestamp >= d.claimDeadline, "chua het han nhan");
        uint256 released = d.amount - d.claimed;
        d.closed = true;
        totalReserved -= released;
        emit DistributionClosed(id, released);
    }
}
