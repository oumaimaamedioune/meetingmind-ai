export type TaskStatus = 'todo' | 'in_progress' | 'done';

export const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'À faire',
  in_progress: 'En cours',
  done: 'Terminée',
};

export type SourceType = 'video' | 'audio' | 'text';

/** Réponse du service FastAPI (POST /analyze). */
export interface AnalysisResult {
  transcription: string;
  analyse: {
    resume: string;
    decisions: { texte: string; extrait: string }[];
    taches: {
      description: string;
      responsable: string | null;
      echeance: string | null;
      extrait: string;
    }[];
  };
  avertissements: string[];
  elements_rejetes: number;
  metriques: {
    duree_audio_s: number;
    duree_extraction_ms: number;
    duree_transcription_ms: number;
    duree_analyse_ms: number;
    duree_totale_ms: number;
  };
}

export interface MeetingRow {
  id: string;
  title: string;
  meeting_date: string | null;
  file_name: string | null;
  source_type: SourceType;
  transcript: string;
  summary: string;
  status: 'draft' | 'validated';
  created_by: string;
  created_at: string;
}

export interface DecisionRow {
  id: string;
  meeting_id: string;
  text: string;
  quote: string;
  position: number;
}

export interface TaskRow {
  id: string;
  meeting_id: string;
  description: string;
  assignee_name: string | null;
  due_date: string | null;
  quote: string;
  status: TaskStatus;
}
