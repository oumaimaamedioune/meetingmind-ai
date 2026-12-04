import { CircleCheck, Mic } from 'lucide-react';

const bars = [10, 18, 28, 14, 24, 30, 16, 26, 12, 20, 8];

/** Aperçu décoratif du produit, dessiné en HTML/CSS. */
export default function HeroVisual() {
  return (
    <div className="hv" aria-hidden="true">
      <div className="hv-wave">
        <span className="mic">
          <Mic size={18} />
        </span>
        <span className="hv-bars">
          {bars.map((h, i) => (
            <b key={i} style={{ height: h }} />
          ))}
        </span>
      </div>

      <div className="hv-check">
        <div>
          <CircleCheck size={18} /> Résumé
        </div>
        <div>
          <CircleCheck size={18} /> Décisions
        </div>
        <div>
          <CircleCheck size={18} /> Tâches
        </div>
      </div>

      <div className="hv-window">
        <div className="hv-bar">
          <i />
          <i />
          <i />
        </div>
        <div className="hv-body">
          <div className="hv-side">
            <span />
            <span />
            <span />
            <span />
            <span />
          </div>
          <div className="hv-main">
            <div className="hv-line" style={{ width: '45%', height: 12, background: '#cfdcf8' }} />
            <div className="hv-row">
              <div className="hv-card">
                <div className="hv-line" style={{ width: '80%' }} />
                <div className="hv-line" style={{ width: '60%' }} />
                <div className="hv-line" style={{ width: '70%' }} />
              </div>
              <div className="hv-card">
                <div className="hv-line" style={{ width: '70%' }} />
                <div className="hv-line" style={{ width: '85%' }} />
                <div className="hv-line" style={{ width: '50%' }} />
              </div>
            </div>
            <div className="hv-card">
              <div className="hv-line" style={{ width: '90%' }} />
              <div className="hv-line" style={{ width: '75%' }} />
              <div className="hv-line" style={{ width: '82%' }} />
              <div className="hv-line" style={{ width: '40%' }} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
