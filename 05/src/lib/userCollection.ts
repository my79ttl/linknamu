import type {
  AnyBulkWriteOperation,
  BulkWriteOptions,
  BulkWriteResult,
  Collection,
  CountDocumentsOptions,
  DeleteResult,
  Document,
  Filter,
  FindOptions,
  ObjectId,
  UpdateFilter,
  WithId,
} from "mongodb";

/**
 * 한 사용자의 문서만 다루는 컬렉션. 모든 조건에 user_id를 더하고, 새 문서에는 user_id를 넣는다.
 * 저장소가 쓰는 메서드만 둔다. 여기 없는 메서드는 컴파일되지 않으므로 사용자 구분을 빠뜨린 쿼리가 생기지 않는다.
 */
export class UserCollection<T extends { _id: ObjectId }> {
  constructor(
    private readonly raw: Collection<Document>,
    private readonly userId: ObjectId,
  ) {}

  // user_id를 마지막에 두어 호출 쪽 조건이 덮어쓸 수 없게 한다.
  private own(filter: Filter<T> = {}): Filter<Document> {
    return { ...(filter as Filter<Document>), user_id: this.userId };
  }

  find(filter?: Filter<T>, options?: FindOptions) {
    return this.raw.find<WithId<T>>(this.own(filter), options);
  }

  findOne(filter: Filter<T>): Promise<WithId<T> | null> {
    return this.raw.findOne<WithId<T>>(this.own(filter));
  }

  countDocuments(filter: Filter<T>, options?: CountDocumentsOptions): Promise<number> {
    return this.raw.countDocuments(this.own(filter), options);
  }

  aggregate<R extends Document>(pipeline: Document[]) {
    return this.raw.aggregate<R>([{ $match: { user_id: this.userId } }, ...pipeline]);
  }

  async insertOne(doc: T): Promise<void> {
    await this.raw.insertOne({ ...doc, user_id: this.userId });
  }

  async findOneAndUpdate(
    filter: Filter<T>,
    update: UpdateFilter<T>,
    options: { returnDocument: "before" | "after" },
  ): Promise<WithId<T> | null> {
    const doc = await this.raw.findOneAndUpdate(this.own(filter), update as UpdateFilter<Document>, options);
    return doc as WithId<T> | null;
  }

  deleteOne(filter: Filter<T>): Promise<DeleteResult> {
    return this.raw.deleteOne(this.own(filter));
  }

  bulkWrite(ops: AnyBulkWriteOperation<T>[], options?: BulkWriteOptions): Promise<BulkWriteResult> {
    const owned = ops.map((op) => {
      if (!("updateOne" in op)) throw new Error("UserCollection.bulkWrite는 updateOne만 지원합니다.");
      return { updateOne: { ...op.updateOne, filter: this.own(op.updateOne.filter) } };
    });
    return this.raw.bulkWrite(owned as AnyBulkWriteOperation<Document>[], options);
  }
}
