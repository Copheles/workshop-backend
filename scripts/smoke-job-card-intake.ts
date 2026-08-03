import "dotenv/config";

import * as jobCardService from "../src/features/job-card/job-card.service";
import { prisma } from "../src/db/client";
import type { AuthUser } from "../src/features/auth/auth.types";

const actor: AuthUser = {
  role: "admin",
  username: "admin",
};

function uniquePlate(): string {
  const suffix = String(Date.now()).slice(-6);
  return `INT-${suffix}`;
}

async function main() {
  const plateNumber = uniquePlate();

  console.log("1) Intake new plate + customer + vehicle...");
  const first = await jobCardService.createJobCardIntake(
    {
      plateNumber,
      customerName: "Intake Smoke Customer",
      customerPhone: `09${String(Date.now()).slice(-8)}`,
      make: "Toyota",
      model: "Vios",
      complaint: "Smoke test intake — new vehicle",
      odometerIn: 45000,
      status: "OPEN",
    },
    actor,
  );
  if (!first.id || first.vehicle.plateNumber !== plateNumber.toUpperCase()) {
    throw new Error("First intake did not create expected job/vehicle");
  }

  const vehicleCount = await prisma.vehicle.count({
    where: { plateNumber: plateNumber.toUpperCase() },
  });
  if (vehicleCount !== 1) {
    throw new Error("Expected exactly one vehicle for plate");
  }

  console.log(`   job ${first.jobNumber} vehicle ${first.vehicle.plateNumber}`);

  console.log("2) Intake same plate again (reuse vehicle)...");
  const second = await jobCardService.createJobCardIntake(
    {
      plateNumber,
      customerName: "Should Not Matter",
      make: "Ignored",
      model: "Ignored",
      complaint: "Smoke test intake — return visit",
      status: "OPEN",
    },
    actor,
  );

  if (second.vehicleId !== first.vehicleId) {
    throw new Error("Second intake should reuse the same vehicle");
  }
  if (second.id === first.id) {
    throw new Error("Second intake should create a new job card");
  }

  console.log(`   job ${second.jobNumber} reused vehicle ${second.vehicleId}`);
  console.log("\nJob card intake smoke passed.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
