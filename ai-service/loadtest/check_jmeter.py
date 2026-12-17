"""Vérifie les résultats d'un test JMeter (fichier .jtl au format CSV) contre des seuils.

JMeter ne fait pas échouer la commande quand les performances sont mauvaises : ce script le fait,
comme les « thresholds » de k6.

    python loadtest/check_jmeter.py results.jtl --max-error-rate 0.01 --max-p95-ms 500
"""

import argparse
import csv
import math
import sys
from pathlib import Path


def summarize(jtl: Path) -> dict[str, float]:
    with jtl.open(newline="", encoding="utf-8") as handle:
        rows = list(csv.DictReader(handle))
    if not rows:
        raise SystemExit("Fichier de résultats vide : le test n'a rien envoyé.")
    elapsed = sorted(int(row["elapsed"]) for row in rows)
    failures = sum(1 for row in rows if row["success"].lower() != "true")
    p95_rank = max(math.ceil(0.95 * len(elapsed)) - 1, 0)  # rang « le plus proche » du 95e centile
    return {
        "requests": len(rows),
        "error_rate": failures / len(rows),
        "p95_ms": elapsed[p95_rank],
        "avg_ms": sum(elapsed) / len(elapsed),
        "max_ms": elapsed[-1],
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("jtl", type=Path)
    parser.add_argument("--max-error-rate", type=float, default=0.01)
    parser.add_argument("--max-p95-ms", type=float, default=500)
    args = parser.parse_args(argv)

    stats = summarize(args.jtl)
    print(
        f"JMeter : {stats['requests']:.0f} requêtes, erreurs {stats['error_rate']:.2%}, "
        f"moyenne {stats['avg_ms']:.1f} ms, p95 {stats['p95_ms']:.0f} ms, max {stats['max_ms']:.0f} ms"
    )
    ok = True
    if stats["error_rate"] > args.max_error_rate:
        print(f"ÉCHEC : taux d'erreurs supérieur à {args.max_error_rate:.2%}")
        ok = False
    if stats["p95_ms"] > args.max_p95_ms:
        print(f"ÉCHEC : p95 supérieur à {args.max_p95_ms:.0f} ms")
        ok = False
    if ok:
        print("Seuils respectés.")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
