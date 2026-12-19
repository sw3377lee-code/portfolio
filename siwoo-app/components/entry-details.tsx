type Details = {
  section: string;
  subtitle: string | null;
  description: string | null;
  organization: string | null;
  result: string | null;
  start_date: string | null;
  end_date: string | null;
  hours: number | null;
  tags: string[];
  external_url: string | null;
};

type DocumentAsset = { id: string; original_name: string; mime_type: string };

function webAddress(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch { return null; }
}

export default function EntryDetails({entry,assets}: {entry: Details; assets: DocumentAsset[]}) {
  const skill = entry.section === "skill";
  const link = skill ? null : webAddress(entry.external_url);
  const start = entry.start_date;
  const end = entry.end_date;
  return <>
    {!skill && entry.subtitle && <p>{entry.subtitle}</p>}
    {entry.description && <p className="description">{entry.description}</p>}
    {!skill && <>
      {entry.organization && <p>{entry.organization}</p>}
      {entry.result && <p>{entry.result}</p>}
      {(start || end) && <p>{start && end ? start+" ~ "+end : start || end+"까지"}</p>}
      {entry.hours != null && <p>{entry.hours}시간</p>}
    </>}
    {entry.tags.length > 0 && <div className="keywords">
      {entry.tags.map((tag,i) => <span key={i}># {tag}</span>)}
    </div>}
    {link && <a className="external" href={link} target="_blank" rel="noopener noreferrer">
      {entry.section === "work" ? "작품 링크 열기" : "관련 링크 열기"}
    </a>}
    {assets.filter(asset => asset.mime_type === "application/pdf").map(asset =>
      <a className="external" key={asset.id} href={"/api/media/"+asset.id} target="_blank" rel="noopener noreferrer">
        {asset.original_name} (PDF)
      </a>
    )}
  </>;
}
