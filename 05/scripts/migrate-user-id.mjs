// 로그인 도입 전에 만든 목표·주간 계획·할 일에 주인(user_id)을 정한다.
//   npm run migrate:user-id -- <GitHub username>          바꿀 개수만 보여 준다
//   npm run migrate:user-id -- <GitHub username> --apply  실제로 저장한다
// 그 사용자가 앱에 한 번 로그인한 뒤에 실행한다. 이미 주인이 있는 문서는 건드리지 않으므로 여러 번 실행해도 된다.
import { pathToFileURL } from "node:url";
import { MongoClient } from "mongodb";

const COLLECTIONS = ["yearGoals", "weeklyPlans", "todos"];

/**
 * @param {import("mongodb").Db} db
 * @param {string} username
 * @param {{ apply: boolean }} options
 * @returns {Promise<Record<string, number>>} 컬렉션별로 바꾼(미리보기면 바꿀) 문서 수
 */
export async function migrateUserId(db, username, { apply }) {
  // GitHub username은 대소문자를 구분하지 않는다
  const users = await db
    .collection("users")
    .find({ username }, { collation: { locale: "en", strength: 2 } })
    .toArray();
  if (users.length === 0) {
    throw new Error(`'${username}' 사용자가 없습니다. 앱에 GitHub로 한 번 로그인한 뒤 다시 실행하세요.`);
  }
  if (users.length > 1) {
    throw new Error(`'${username}' 사용자가 여러 명입니다. 본인 계정으로 다시 로그인해 정보를 갱신한 뒤 확인하세요.`);
  }

  const unowned = { user_id: { $exists: false } };
  /** @type {Record<string, number>} */
  const counts = {};
  for (const name of COLLECTIONS) {
    const col = db.collection(name);
    counts[name] = apply
      ? (await col.updateMany(unowned, { $set: { user_id: users[0]._id } })).modifiedCount
      : await col.countDocuments(unowned);
  }
  return counts;
}

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const names = args.filter((a) => a !== "--apply");
  if (names.length !== 1 || names[0].startsWith("-")) {
    throw new Error("사용법: npm run migrate:user-id -- <GitHub username> [--apply]");
  }
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI 환경 변수가 없습니다. .env.local을 확인하세요.");

  const client = await new MongoClient(process.env.MONGODB_URI).connect();
  try {
    const db = client.db(process.env.MONGODB_DB ?? "todo-app");
    const counts = await migrateUserId(db, names[0], { apply });
    console.log(`DB '${db.databaseName}', 사용자 '${names[0]}'`);
    for (const [name, n] of Object.entries(counts)) console.log(`  ${name}: ${n}개 ${apply ? "저장함" : "바꿀 예정"}`);
    if (!apply) console.log("미리보기입니다. 저장하려면 --apply를 붙여 다시 실행하세요.");
  } finally {
    await client.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
