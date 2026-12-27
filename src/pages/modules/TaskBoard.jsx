import { useState } from "react";
import { Badge, Drawer, DetailList } from "../../components/ui";
import { date } from "../../components/ui/format";

const TaskBoard = ({ rows, columns, column, order }) => {
  const [active, setActive] = useState(null);

  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
      {order.map((name) => {
        const cards = rows.filter((row) => row[column] === name);
        return (
          <section key={name} className="min-w-0 rounded-xl border border-tint-border bg-tint p-3">
            <h2 className="mb-2 flex justify-between text-sm font-semibold text-ink">
              {name}
              <span className="tabular-nums text-muted">{cards.length}</span>
            </h2>
            <div className="space-y-2">
              {cards.length === 0 && <p className="py-4 text-center text-xs text-muted">No tasks</p>}
              {cards.map((task) => (
                <button key={task.id} type="button" onClick={() => setActive(task)} className="card block w-full p-3 text-left hover:border-primary">
                  <span className="block text-sm font-medium text-ink">{task.title}</span>
                  <span className="block truncate text-xs text-muted">{task.client}</span>
                  <span className="mt-2 flex items-center justify-between gap-2 text-xs text-muted">
                    <span className="min-w-0">
                      <span className="block truncate">{task.assignee}</span>
                      <span className="block tabular-nums">{date(task.due)}</span>
                    </span>
                    <Badge value={task.priority} />
                  </span>
                </button>
              ))}
            </div>
          </section>
        );
      })}
      <Drawer open={Boolean(active)} title={active?.title || ""} subtitle={active?.id} onClose={() => setActive(null)}>
        {active && <DetailList record={active} columns={columns} />}
      </Drawer>
    </div>
  );
};

export default TaskBoard;
