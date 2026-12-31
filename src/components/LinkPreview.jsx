import '../styles/library.css';

export default function LinkPreview({ node }) {
  const url = /^https?:\/\//i.test(node.url || '') ? node.url : node.url ? `https://${node.url}` : '';
  return (
    <div className="lk">
      <div className="lk-head">
        <div><b>{node.name}</b><small dir="ltr">{url}</small></div>
        <a className="as-btn" href={url} target="_blank" rel="noopener noreferrer">افتحه في تبويب جديد</a>
      </div>
      <iframe title={node.name} src={url} sandbox="allow-scripts allow-same-origin allow-popups allow-forms" />
      <p>تمنع بعض المواقع عرضها هنا. افتح الرابط في تبويب جديد.</p>
    </div>
  );
}
