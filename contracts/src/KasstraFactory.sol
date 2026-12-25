// SPDX-License-Identifier: MIT
pragma solidity 0.8.37;

import {IMLDSAVerifier, ML_DSA_65} from "mldsa-solidity/IMLDSAVerifier.sol";
import {KasstraTreasury} from "./KasstraTreasury.sol";

/// @title KasstraFactory
/// @notice Creates treasuries and keeps a list of them. It has no owner, no fee, no switch, and no power over any
///         treasury it has created.
contract KasstraFactory {
    /// @notice The ML-DSA verifier every treasury from this factory uses for good.
    IMLDSAVerifier public immutable VERIFIER;

    address[] private _all;
    mapping(address owner => address[]) private _of;
    mapping(address treasury => bool) public isTreasury;

    event TreasuryCreated(address indexed owner, address indexed treasury, bytes32 indexed keyHash);

    error UnsuitableVerifier();

    constructor(IMLDSAVerifier verifier) {
        if (address(verifier).code.length == 0 || !verifier.supportsParamSet(ML_DSA_65)) revert UnsuitableVerifier();
        VERIFIER = verifier;
    }

    /// @notice Creates a treasury owned by the caller and bound to this ML-DSA-65 public key (1,952 bytes).
    ///         It refuses deposits until the caller proves the key on chain with KasstraTreasury.arm.
    function createTreasury(bytes calldata publicKey) external returns (address treasury) {
        treasury = address(new KasstraTreasury(msg.sender, VERIFIER, publicKey));
        isTreasury[treasury] = true;
        _all.push(treasury);
        _of[msg.sender].push(treasury);
        emit TreasuryCreated(msg.sender, treasury, keccak256(publicKey));
    }

    function treasuryCount() external view returns (uint256) {
        return _all.length;
    }

    function treasuryAt(uint256 index) external view returns (address) {
        return _all[index];
    }

    function treasuriesOf(address owner) external view returns (address[] memory) {
        return _of[owner];
    }
}
