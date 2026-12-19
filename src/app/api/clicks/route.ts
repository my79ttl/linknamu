import { getClicksCollection } from "@/lib/mongodb";
import { profile } from "@/data/profile";

/** GET /api/clicks → 모든 링크의 클릭 수를 한 번에 반환. 예: { "github": 42, "vercel": 0 } */
export async function GET() {
  try {
    const clicks = await getClicksCollection();
    const ids = profile.links.map((link) => link.id);
    const docs = await clicks.find({ _id: { $in: ids } }).toArray();

    const counts: Record<string, number> = Object.fromEntries(ids.map((id) => [id, 0]));
    for (const doc of docs) counts[doc._id] = doc.count;

    return Response.json(counts, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[GET /api/clicks]", error);
    return Response.json({ error: "클릭 수를 불러오지 못했습니다." }, { status: 500 });
  }
}
