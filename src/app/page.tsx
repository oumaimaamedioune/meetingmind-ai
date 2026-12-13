import Link from 'next/link';
import {
  ArrowRight,
  CalendarCheck,
  CircleCheck,
  FileText,
  ShieldCheck,
  Sparkles,
  Users,
  Mic,
} from 'lucide-react';
import Logo from '@/components/Logo';
import HeroVisual from '@/components/HeroVisual';

const features = [
  {
    icon: Mic,
    tone: 'ic-blue',
    title: 'Résumé automatique',
    text: 'Obtenez un résumé clair et concis des sujets abordés dans vos réunions.',
  },
  {
    icon: CircleCheck,
    tone: 'ic-green',
    title: 'Décisions & Tâches',
    text: 'Retrouvez les décisions, les responsables et les échéances, sans rien inventer.',
  },
  {
    icon: ShieldCheck,
    tone: 'ic-violet',
    title: 'Sécurité & Contrôle',
    text: 'Chaque entreprise ne voit que ses données, et vous validez tout avant enregistrement.',
  },
  {
    icon: Users,
    tone: 'ic-orange',
    title: 'Collaboration fluide',
    text: 'Le responsable invite son équipe par email et chacun suit ses tâches.',
  },
];

const steps = [
  { title: 'Importez', text: 'Ajoutez la vidéo, l\'audio ou la transcription de votre réunion.' },
  { title: 'Analysez', text: "L'IA génère le résumé, les décisions, les tâches, les responsables et les dates." },
  { title: 'Validez et suivez', text: 'Vous corrigez si besoin, puis suivez l\'avancement de chaque tâche.' },
];

export default function HomePage() {
  return (
    <div className="landing" id="accueil">
      <div className="container">
        <header className="nav">
          <Logo />
          <nav className="nav-links" aria-label="Navigation principale">
            <a href="#accueil">Accueil</a>
            <a href="#fonctionnalites">Fonctionnalités</a>
            <a href="#etapes">Comment ça marche</a>
          </nav>
          <div className="nav-actions">
            <Link className="btn btn-outline" href="/login">
              Se connecter
            </Link>
            <Link className="btn" href="/signup">
              Commencer gratuitement <ArrowRight size={16} />
            </Link>
          </div>
        </header>

        <section className="hero">
          <div>
            <span className="pill">
              <Sparkles size={15} /> IA au service de vos réunions
            </span>
            <h1>
              Vos réunions, transformées en <span className="grad">actions concrètes.</span>
            </h1>
            <p className="lead">
              MeetingMind AI analyse vos réunions et génère un compte rendu structuré, prêt à être suivi par toute
              l'équipe.
            </p>
            <div className="hero-actions">
              <Link className="btn" href="/signup">
                Commencer gratuitement <ArrowRight size={16} />
              </Link>
              <a className="btn btn-outline" href="#etapes">
                Comment ça marche
              </a>
            </div>
          </div>
          <HeroVisual />
        </section>

        <section className="section" id="fonctionnalites">
          <h2 className="section-title">Une solution intelligente et complète</h2>
          <p className="section-sub">Tout ce qu'il faut pour ne plus rien oublier après une réunion.</p>
          <div className="feat-grid">
            {features.map(({ icon: Icon, tone, title, text }) => (
              <div key={title} className="card feat">
                <div className={`icon-circle ${tone}`}>
                  <Icon size={24} />
                </div>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="section" id="etapes">
          <h2 className="section-title">Comment ça marche</h2>
          <p className="section-sub">Trois étapes, de la réunion au suivi des actions.</p>
          <div className="steps">
            {steps.map((s, i) => (
              <div key={s.title} className="card step">
                <span className="num">{i + 1}</span>
                <div>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="section">
          <div className="cta-band">
            <CalendarCheck className="deco" size={170} />
            <div>
              <h2>Prêt à rendre vos réunions plus productives ?</h2>
              <p>Commencez dès aujourd'hui, c'est gratuit !</p>
            </div>
            <Link className="btn btn-white" href="/signup">
              Créer un compte <ArrowRight size={16} />
            </Link>
          </div>
        </section>

        <footer className="footer">
          <Logo size={22} />
          <span>
            <FileText size={14} style={{ verticalAlign: '-2px' }} /> © {new Date().getFullYear()} MeetingMind AI
          </span>
        </footer>
      </div>
    </div>
  );
}
