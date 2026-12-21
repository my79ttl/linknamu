import { TodoItem } from "@/components/todo/TodoItem";
import type { Todo, WeeklyPlan } from "@/lib/types";

interface Props {
  todos: Todo[];
  weeks: WeeklyPlan[];
  show: "date" | "week";
  emptyText: string;
  label: string;
}

export function TodoList({ todos, weeks, show, emptyText, label }: Props) {
  if (todos.length === 0) return <p className="empty">{emptyText}</p>;
  return (
    <ul className="flex flex-col gap-2" aria-label={label}>
      {todos.map((t) => (
        <TodoItem key={t.id} todo={t} weeks={weeks} show={show} />
      ))}
    </ul>
  );
}
