'use client';

import { useRef, useState, type DragEvent } from 'react';
import {
  CircleCheck,
  CloudUpload,
  FileAudio,
  FileText,
  LoaderCircle,
  Sparkles,
  Trash2,
  Video,
} from 'lucide-react';
import ResultsPanel from '@/components/ResultsPanel';
import { createClient } from '@/lib/supabase/client';
import { todayISO } from '@/lib/format';
import type { AnalysisResult, SourceType } from '@/lib/types';

// Doit rester inférieur ou égal à MAX_UPLOAD_MB du service FastAPI et à la limite de l'hébergeur.
const MAX_MB = Number(process.env.NEXT_PUBLIC_MAX_UPLOAD_MB) || 50;
const AI_URL = (process.env.NEXT_PUBLIC_AI_SERVICE_URL || 'http://localhost:8000').replace(/\/$/, '');
const ANALYSIS_TIMEOUT_MS = 5 * 60 * 1000;
const ALLOWED = ['mp4', 'mp3', 'wav', 'txt'];

function extensionOf(name: string) {
  return name.split('.').pop()?.toLowerCase() ?? '';
}

function formatSize(bytes: number) {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function sourceTypeOf(ext: string): SourceType {
  if (ext === 'mp4') return 'video';
  if (ext === 'txt') return 'text';
  return 'audio';
}

function httpErrorMessage(status: number, detail: unknown): string {
  if (typeof detail === 'string' && detail) return detail;
  if (status === 401) return 'Votre session a expiré. Reconnectez-vous puis réessayez.';
  if (status === 403) return "Votre compte n'est rattaché à aucune entreprise.";
  if (status === 413) return 'Fichier trop volumineux pour le service d\'analyse.';
  if (status === 429) return "Trop d'analyses en peu de temps. Réessayez plus tard.";
  return "Le service d'analyse a rencontré un problème. Réessayez dans un instant.";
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
  const [loading, setLoading] = useState(false);
  const [analysis, setAnalysis] = useState<{ id: number; result: AnalysisResult; fileName: string; ext: string } | null>(null);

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

  function reset() {
    clear();
    setAnalysis(null);
  }

  async function analyze() {
    if (!file || loading) return;
    setLoading(true);
    setError(null);
    setAnalysis(null);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ANALYSIS_TIMEOUT_MS);
    try {
      const {
        data: { session },
      } = await createClient().auth.getSession();
      if (!session) {
        setError('Votre session a expiré. Reconnectez-vous puis réessayez.');
        return;
      }

      const body = new FormData();
      body.append('file', file);
      body.append('date_reunion', todayISO());

      const response = await fetch(`${AI_URL}/analyze`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
        body,
        signal: controller.signal,
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        setError(httpErrorMessage(response.status, payload?.detail));
        return;
      }
      setAnalysis({
        id: Date.now(),
        result: (await response.json()) as AnalysisResult,
        fileName: file.name,
        ext: extensionOf(file.name),
      });
    } catch (e) {
      setError(
        e instanceof DOMException && e.name === 'AbortError'
          ? "L'analyse a pris trop de temps. Essayez avec un fichier plus court."
          : "Impossible de joindre le service d'analyse. Vérifiez qu'il est démarré.",
      );
    } finally {
      clearTimeout(timer);
      setLoading(false);
    }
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
          disabled={!file || loading}
          onClick={analyze}
        >
          {loading ? <LoaderCircle className="spin" size={18} /> : <Sparkles size={18} />}
          {loading ? 'Analyse en cours…' : 'Analyser la réunion'}
        </button>
        <p className="hint" style={{ textAlign: 'center', marginTop: 8, marginBottom: 0 }}>
          {file ? "L'IA ne retient que ce qui est dit dans la réunion." : 'Choisissez un fichier pour commencer.'}
        </p>
      </section>

      {/* ---------- 2. Résultats : Résumé / Tâches ---------- */}
      <ResultsPanel
        key={analysis?.id ?? 'empty'}
        analysis={analysis?.result ?? null}
        loading={loading}
        fileName={analysis?.fileName ?? ''}
        sourceType={sourceTypeOf(analysis?.ext ?? '')}
        meetingDate={todayISO()}
        onReset={reset}
      />
    </div>
  );
}
