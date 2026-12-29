import Dialog from './Dialog';

/* A paragraph elsewhere in the writer's own work that says nearly the same. */
export default function EchoDialog({ snippet, onClose }) {
  return (
    <Dialog title="صدى" note="كتبت فقرة تشبه هذه كثيرًا في مكان آخر." onClose={onClose}>
      <article className="ai-card">
        <small>من كتابتك · {snippet.source}</small>
        <p>{snippet.text}</p>
      </article>
    </Dialog>
  );
}
