import bcrypt from "bcryptjs";
import { connectDB, closeDB, getCollection } from "../config/database.js";

const DEMO_TAG = "oldhaat-demo-v1";
const DEMO_SELLER_EMAIL = "demo.seller@oldhaat.local";

const categories = [
  { name: "Electronics", slug: "electronics", description: "Phones, laptops, gadgets and accessories" },
  { name: "Furniture", slug: "furniture", description: "Home and office furniture" },
  { name: "Vehicles", slug: "vehicles", description: "Bikes and personal transport" },
  { name: "Books", slug: "books", description: "Books and study materials" },
];

const listings = [
  {
    demoKey: "macbook-air-m1",
    title: "MacBook Air M1 (8GB/256GB)",
    description: "MacBook Air M1 in clean condition, used for study and light work. Battery backup is solid, charger included. Pickup available from Dhanmondi, Dhaka.",
    price: 65000,
    condition: "good",
    categorySlug: "electronics",
    location: "Dhanmondi, Dhaka",
    images: ["/demo/macbook-air-m1.jpg"],
  },
  {
    demoKey: "iphone-13",
    title: "iPhone 13 128GB (Midnight)",
    description: "Original iPhone 13 with 128GB storage. No major scratches, Face ID and battery health are good. Box not included. Selling from Uttara, Dhaka.",
    price: 42000,
    condition: "good",
    categorySlug: "electronics",
    location: "Uttara, Dhaka",
    images: ["/demo/iphone-13.jpg"],
  },
  {
    demoKey: "canon-dslr",
    title: "Canon DSLR Camera with Lens",
    description: "Canon DSLR with standard lens, great for beginners and content creators. Shutter works perfectly and lens is clean. Available in Mirpur, Dhaka.",
    price: 28500,
    condition: "fair",
    categorySlug: "electronics",
    location: "Mirpur, Dhaka",
    images: ["/demo/canon-dslr.jpg"],
  },
  {
    demoKey: "study-desk",
    title: "Wooden Study Desk",
    description: "Sturdy wooden study desk with enough space for laptop and books. Minor signs of use, no damage. Ideal for students. Location: Khulna.",
    price: 4500,
    condition: "good",
    categorySlug: "furniture",
    location: "Khulna",
    images: ["/demo/study-desk.jpg"],
  },
  {
    demoKey: "mountain-bike",
    title: "Mountain Bike (21 Speed)",
    description: "Well-maintained mountain bike with smooth gears and strong brakes. Perfect for city rides and weekend use. Selling from Chattogram.",
    price: 12000,
    condition: "good",
    categorySlug: "vehicles",
    location: "Chattogram",
    images: ["/demo/mountain-bike.jpg"],
  },
  {
    demoKey: "gaming-keyboard",
    title: "RGB Mechanical Gaming Keyboard",
    description: "Mechanical gaming keyboard with RGB backlight and responsive keys. Used carefully, all keys working. Pickup from Rajshahi.",
    price: 3200,
    condition: "like-new",
    categorySlug: "electronics",
    location: "Rajshahi",
    images: ["/demo/gaming-keyboard.jpg"],
  },
  {
    demoKey: "study-table-lamp",
    title: "Adjustable Study Table Lamp",
    description: "Adjustable LED study lamp with warm light, perfect for desk setup. Low power use and clean condition. Location: Sylhet.",
    price: 1200,
    condition: "like-new",
    categorySlug: "furniture",
    location: "Sylhet",
    images: ["/demo/study-table-lamp.jpg"],
  },
  {
    demoKey: "sony-headphones",
    title: "Sony Wireless Headphones",
    description: "Comfortable Sony wireless headphones with clear sound and good bass. Includes charging cable. Lightly used in Gazipur.",
    price: 8500,
    condition: "good",
    categorySlug: "electronics",
    location: "Gazipur",
    images: ["/demo/sony-headphones.jpg"],
  },
  {
    demoKey: "fiction-book-collection",
    title: "Fiction Book Collection (10 Books)",
    description: "A bundle of 10 popular fiction books in readable condition. Great for casual readers and students. Pickup from Mohammadpur, Dhaka.",
    price: 1500,
    condition: "fair",
    categorySlug: "books",
    location: "Mohammadpur, Dhaka",
    images: ["/demo/fiction-books.jpg"],
  },
  {
    demoKey: "office-chair",
    title: "Ergonomic Office Chair",
    description: "Comfortable ergonomic office chair with adjustable height and back support. Used in home office, no major defects. Location: Banani, Dhaka.",
    price: 7500,
    condition: "good",
    categorySlug: "furniture",
    location: "Banani, Dhaka",
    images: ["/demo/office-chair.jpg"],
  },
];

async function upsertDemoSeller() {
  const users = getCollection("users");
  const sellers = getCollection("sellers");
  const now = new Date();

  let user = await users.findOne({ email: DEMO_SELLER_EMAIL });
  if (!user) {
    const password = await bcrypt.hash("DemoSeller123!", 10);
    const doc = {
      name: "OldHaat Demo Seller",
      email: DEMO_SELLER_EMAIL,
      password,
      role: "seller",
      avatarUrl: "",
      isDemo: true,
      demoTag: DEMO_TAG,
      createdAt: now,
      updatedAt: now,
    };
    const result = await users.insertOne(doc);
    user = { ...doc, _id: result.insertedId };
  } else {
    await users.updateOne(
      { _id: user._id },
      { $set: { role: "seller", isDemo: true, demoTag: DEMO_TAG, updatedAt: now } },
    );
    user = await users.findOne({ _id: user._id });
  }

  const existingSeller = await sellers.findOne({ userId: user._id });
  if (!existingSeller) {
    await sellers.insertOne({
      userId: user._id,
      shopName: "OldHaat Demo Shop",
      description: "Demo seller account used for showcasing OldHaat marketplace listings.",
      phone: "01700000000",
      location: "Dhaka, Bangladesh",
      status: "approved",
      rejectionReason: "",
      reviewedBy: null,
      reviewedAt: now,
      isDemo: true,
      demoTag: DEMO_TAG,
      createdAt: now,
      updatedAt: now,
    });
  } else {
    await sellers.updateOne(
      { _id: existingSeller._id },
      {
        $set: {
          shopName: "OldHaat Demo Shop",
          description: "Demo seller account used for showcasing OldHaat marketplace listings.",
          location: "Dhaka, Bangladesh",
          status: "approved",
          rejectionReason: "",
          isDemo: true,
          demoTag: DEMO_TAG,
          updatedAt: now,
        },
      },
    );
  }

  const seller = await sellers.findOne({ userId: user._id });
  return { user, seller };
}

async function upsertCategories() {
  const col = getCollection("categories");
  const now = new Date();
  const map = new Map();

  for (const cat of categories) {
    const existing = await col.findOne({ slug: cat.slug });
    if (!existing) {
      const doc = { ...cat, isDemo: true, demoTag: DEMO_TAG, createdAt: now };
      const res = await col.insertOne(doc);
      map.set(cat.slug, { ...doc, _id: res.insertedId });
    } else {
      await col.updateOne({ _id: existing._id }, { $set: { name: cat.name, description: cat.description } });
      map.set(cat.slug, { ...existing, name: cat.name, description: cat.description });
    }
  }

  return map;
}

async function upsertListings({ seller, user }, categoryMap) {
  const col = getCollection("listings");
  const now = new Date();
  let created = 0;
  let updated = 0;

  for (const item of listings) {
    const category = categoryMap.get(item.categorySlug);
    if (!category) throw new Error(`Missing category for ${item.categorySlug}`);

    const doc = {
      title: item.title,
      description: item.description,
      price: item.price,
      categoryId: category._id,
      condition: item.condition,
      images: item.images,
      availability: true,
      location: item.location,
      sellerId: user._id,
      sellerProfileId: seller._id,
      status: "approved",
      moderationReason: "",
      reviewedBy: null,
      reviewedAt: now,
      isDemo: true,
      demoTag: DEMO_TAG,
      demoKey: item.demoKey,
      updatedAt: now,
    };

    const existing = await col.findOne({ demoTag: DEMO_TAG, demoKey: item.demoKey });
    if (!existing) {
      await col.insertOne({ ...doc, createdAt: now });
      created += 1;
    } else {
      await col.updateOne({ _id: existing._id }, { $set: doc });
      updated += 1;
    }
  }

  return { created, updated, total: listings.length };
}

async function main() {
  await connectDB();
  try {
    const seller = await upsertDemoSeller();
    const categoryMap = await upsertCategories();
    const result = await upsertListings(seller, categoryMap);

    console.log("OldHaat demo seed complete");
    console.log(`Demo seller: ${DEMO_SELLER_EMAIL}`);
    console.log(`Listings created: ${result.created}`);
    console.log(`Listings updated: ${result.updated}`);
    console.log(`Total demo listings: ${result.total}`);
  } finally {
    await closeDB();
  }
}

main().catch((error) => {
  console.error("Demo seed failed:", error.message);
  process.exit(1);
});
