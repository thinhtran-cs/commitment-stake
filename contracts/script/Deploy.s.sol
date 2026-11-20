// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {VmSafe} from "forge-std/Vm.sol";
import {MockUSDC} from "../src/MockUSDC.sol";
import {CommitmentPool} from "../src/CommitmentPool.sol";

/// Deploy MockUSDC, rồi CommitmentPool, rồi duyệt sẵn các ví organizer demo.
/// Ví gửi giao dịch (--account) trở thành owner, tức Admin.
///
///   DEMO_ORGANIZERS=0xAbc...,0xDef... forge script script/Deploy.s.sol --rpc-url fuji --account fuji-deployer --broadcast
///
/// Khi broadcast thật lên Fuji, script ghi địa chỉ hai contract vào shared/deployments/fuji.json.
contract Deploy is Script {
    string internal constant DEPLOYMENTS = "../shared/deployments/fuji.json";

    function run() external returns (MockUSDC usdc, CommitmentPool pool) {
        address[] memory organizers = vm.envOr("DEMO_ORGANIZERS", ",", new address[](0));

        vm.startBroadcast();
        usdc = new MockUSDC();
        pool = new CommitmentPool(usdc);
        for (uint256 i = 0; i < organizers.length; i++) {
            pool.setOrganizer(organizers[i], true);
        }
        vm.stopBroadcast();

        console.log("MockUSDC       ", address(usdc));
        console.log("CommitmentPool ", address(pool));
        console.log("Admin (owner)  ", pool.owner());
        console.log("Organizers     ", organizers.length);

        // Chạy thử (không --broadcast) thì không ghi file, tránh ghi địa chỉ chưa có thật.
        if (block.chainid == 43113 && vm.isContext(VmSafe.ForgeContext.ScriptBroadcast)) {
            vm.writeJson(vm.toString(address(usdc)), DEPLOYMENTS, ".contracts.MockUSDC.address");
            vm.writeJson(vm.toString(address(pool)), DEPLOYMENTS, ".contracts.CommitmentPool.address");
            console.log("Da ghi dia chi vao", DEPLOYMENTS);
        }
    }
}
