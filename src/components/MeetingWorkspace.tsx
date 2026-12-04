'use client';

import { useRef, useState, type DragEvent } from 'react';
import {
  CircleCheck,
  CloudUpload,
  FileAudio,
  FileText,
  Pencil,
  Sparkles,
  SquareCheck,
  Trash2,
  Video,
} from 'lucide-react';

const MAX_MB = 100;
const ALLOWED = ['mp4', 'mp3', 'wav', 'txt'];

function extensionOf(name: string) {
  return name.split('.').pop()?.toLowerCase() ?? '';
}

function formatSize(bytes: number) {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function FileIcon({ ext }: { ext: string }) {
  if (ext === 'mp4') return <Video size={22} />;
  if (ext === 'txt') return <FileText size={22} />;
  return <FileAudio size={22} />;
}

export default function MeetingWorkspace() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [tab, setTab] = useState<'resume' | 'taches'>('resume');

  function pick(candidate: File | undefined) {
    if (!candidate) return;
    if (!ALLOWED.includes(extensionOf(candidate.name))) {
      setError('Format non accepté. Utilisez MP4, MP3, WAV ou TXT.');
      return;
    }
    if (candidate.size > MAX_MB * 1024 * 1024) {
      setError(`Fichier trop volumineux (maximum ${MAX_MB} MB).`);
      return;
    }
    setError(null);
    setFile(candidate);
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    pick(e.dataTransfer.files?.[0]);
  }

  function clear() {
    setFile(null);
    setError(null);
    if (inputRef.current) inputRef.current.value = '';
  }

  return (
    <div className="workspace">
      {/* ---------- 1. Importer ---------- */}
      <section className="card">
        <div className="step-title">
          <span className="num">1</span>
          <h2>Importer votre fichier</h2>
        </div>
        <p className="hint">Ajoutez une vidéo, un audio ou un fichier texte</p>

        <div
          className={`dropzone ${dragging ? 'drag' : ''}`}
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <CloudUpload size={42} />
          <strong>Glissez-déposez votre fichier ici</strong>
          <span className="hint">ou cliquez pour parcourir</span>
          <input
            ref={inputRef}
            type="file"
            accept=".mp4,.mp3,.wav,.txt"
            hidden
            onChange={(e) => pick(e.target.files?.[0])}
          />
        </div>
        <p className="hint" style={{ textAlign: 'center' }}>
          Formats acceptés : MP4, MP3, WAV, TXT · Taille max : {MAX_MB} MB
        </p>

        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        {file && (
          <div className="file-row">
            <div className="thumb">
              <FileIcon ext={extensionOf(file.name)} />
            </div>
            <div className="info">
              <b title={file.name}>{file.name}</b>
              <span>{formatSize(file.size)}</span>
              <div>
                <span className="ready">
                  <CircleCheck size={13} /> Fichier prêt !
                </span>
              </div>
            </div>
            <button type="button" className="icon-btn" onClick={clear} aria-label="Retirer le fichier">
              <Trash2 size={18} />
            </button>
          </div>
        )}

        <button
          type="button"
          className="btn btn-block"
          style={{ marginTop: 14 }}
          disabled
          title="L'analyse par IA sera activée à l'étape suivante du projet"
        >
          <Sparkles size={18} /> Analyser la réunion
        </button>
        <p className="hint" style={{ textAlign: 'center', marginTop: 8, marginBottom: 0 }}>
          L'analyse par IA arrive à la prochaine étape.
        </p>
      </section>

      {/* ---------- 2. Résultats : Résumé / Tâches ---------- */}
      <section className="card">
        <div className="result-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'resume'}
            className={`tab ${tab === 'resume' ? 'active' : ''}`}
            onClick={() => setTab('resume')}
          >
            <FileText size={18} /> Résumé
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'taches'}
            className={`tab ${tab === 'taches' ? 'active' : ''}`}
            onClick={() => setTab('taches')}
          >
            <SquareCheck size={18} /> Tâches
          </button>
          <span className="spacer" />
          <button type="button" className="btn btn-ghost" disabled title="Disponible après l'analyse d'une réunion">
            <Pencil size={16} /> Modifier
          </button>
        </div>

        {tab === 'resume' ? (
          <>
            <div className="summary-box">
              <div className="icon-circle">
                <FileText size={24} />
              </div>
              <div>
                <h3>Résumé de la réunion</h3>
                <p className="hint" style={{ margin: 0 }}>
                  Le résumé généré par l'IA apparaîtra ici après l'analyse d'une réunion.
                </p>
              </div>
            </div>

            <h3 className="block-title">
              <span className="dot dot-violet">
                <CircleCheck size={16} />
              </span>
              Décisions prises
            </h3>
            <div className="placeholder-line">Aucune décision pour l'instant.</div>
          </>
        ) : (
          <>
            <h3 className="block-title" style={{ marginTop: 0 }}>
              <span className="dot dot-green">
                <CircleCheck size={16} />
              </span>
              Tâches à réaliser
            </h3>
            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th>Description</th>
                    <th>Responsable</th>
                    <th>Échéance</th>
                    <th>Extrait</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td colSpan={4} style={{ color: 'var(--muted)', padding: '22px 10px' }}>
                      Aucune tâche pour l'instant. Elles seront extraites automatiquement de vos réunions.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="hint" style={{ marginTop: 12 }}>
              Un responsable ou une échéance non mentionnés dans la réunion resteront vides.
            </p>
          </>
        )}
      </section>
    </div>
  );
}
