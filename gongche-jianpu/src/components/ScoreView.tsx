import type { JianpuBeat, JianpuNote, JianpuScore } from '../lib/model';

function OctaveDots({ count }: { count: number }) {
  return (
    <span className="oct-dots" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className="oct-dot" />
      ))}
    </span>
  );
}

function NoteGlyph({ note }: { note: JianpuNote }) {
  return (
    <span
      className={`note${note.inferred ? ' inferred' : ''}`}
      title={note.inferred ? '此音所在拍为补板眼推断' : undefined}
    >
      <span className="oct-up">
        <OctaveDots count={note.octaveUp} />
      </span>
      <span className="digit-row">
        <span className="digit">{note.text}</span>
        {note.dot && <span className="aug-dot">·</span>}
        {Array.from({ length: note.dashes }, (_, i) => (
          <span key={i} className="dash">
            -
          </span>
        ))}
      </span>
      <span className="underlines">
        {note.underline >= 1 && <span className="uline" />}
        {note.underline >= 2 && <span className="uline" />}
      </span>
      <span className="oct-down">
        <OctaveDots count={note.octaveDown} />
      </span>
    </span>
  );
}

function BeatGroup({ beat }: { beat: JianpuBeat }) {
  return (
    <span className="beat">
      {beat.notes.map((n, i) => (
        <NoteGlyph key={i} note={n} />
      ))}
    </span>
  );
}

export function ScoreView({ score, title }: { score: JianpuScore; title?: string }) {
  return (
    <div className="score">
      <div className="score-title">{title ?? '未名曲'}</div>
      <div className="score-body">
        <div className="score-meta">
          <div className="key-label">{score.keyLabel}</div>
          {score.isSanban ? (
            <div className="time-sig san">散板</div>
          ) : (
            <div className="time-sig">
              <span>{score.beatsPerMeasure}</span>
              <span className="ts-line" />
              <span>{score.beatUnit}</span>
            </div>
          )}
        </div>
        <div className="measures">
          {score.measures.map((m, mi) => (
            <span
              key={mi}
              className={`measure${mi === score.measures.length - 1 ? ' final' : ''}`}
            >
              {m.map((b, bi) => (
                <BeatGroup key={bi} beat={b} />
              ))}
            </span>
          ))}
          {score.measures.length === 0 && <span className="empty">（无内容）</span>}
        </div>
      </div>
    </div>
  );
}
