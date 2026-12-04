import Link from 'next/link';
import { ArrowRight, ChartColumn, CircleCheck, Sparkles, Video } from 'lucide-react';
import MeetingWorkspace from '@/components/MeetingWorkspace';

export default function DashboardPage() {
  return (
    <>
      <section className="banner">
        <div className="row">
          <Sparkles className="sparkle" size={26} />
          <div>
            <h1>
              Votre assistant intelligent pour des <span>réunions plus productives</span>
            </h1>
            <p>Importez, analysez et suivez vos réunions en toute simplicité.</p>
          </div>
        </div>
      </section>

      <MeetingWorkspace />

      <section className="card tracking">
        <div>
          <h2>Suivi de vos réunions</h2>
          <p className="hint" style={{ margin: 0 }}>
            Accédez à l'historique et suivez vos tâches
          </p>
        </div>
        <Link className="btn btn-outline" href="/dashboard/meetings">
          Voir toutes mes réunions <ArrowRight size={16} />
        </Link>

        <div className="stats">
          <div className="stat">
            <div className="icon-circle">
              <Video size={22} />
            </div>
            <div>
              <b>0</b>
              <span>Réunions analysées</span>
            </div>
          </div>
          <div className="stat">
            <div className="icon-circle ic-violet">
              <CircleCheck size={22} />
            </div>
            <div>
              <b>0</b>
              <span>Tâches créées</span>
            </div>
          </div>
          <div className="stat">
            <div className="icon-circle ic-green">
              <ChartColumn size={22} />
            </div>
            <div>
              <b>—</b>
              <span>Taux de complétion</span>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
