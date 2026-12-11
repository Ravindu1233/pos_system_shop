import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

async function main() {
  const name = arg("name");
  const owner = arg("owner");
  const email = arg("email")?.trim().toLowerCase();
  const password = arg("password");

  if (!name || !owner || !email || !password) {
    console.error(
      'Usage: npm run create-shop -- --name "Shop" --owner "Owner Name" --email a@b.com --password Secret123',
    );
    process.exit(1);
  }
  if (password.length < 8) {
    console.error("Password must be at least 8 characters.");
    process.exit(1);
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.error(`A user with email ${email} already exists.`);
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const shop = await prisma.$transaction(async (tx) => {
    const shop = await tx.shop.create({ data: { name } });
    await tx.user.create({
      data: {
        shopId: shop.id,
        name: owner,
        email,
        passwordHash,
        role: "OWNER",
      },
    });
    await tx.category.create({ data: { shopId: shop.id, name: "General" } });
    return shop;
  });

  console.log(`Shop created: ${shop.name} (${shop.id})`);
  console.log(`Owner login: ${email}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
