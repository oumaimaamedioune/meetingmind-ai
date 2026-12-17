"""Tests du script de vérification des résultats JMeter."""

import importlib.util
from pathlib import Path

SCRIPT = Path(__file__).parent.parent / "loadtest" / "check_jmeter.py"
spec = importlib.util.spec_from_file_location("check_jmeter", SCRIPT)
check_jmeter = importlib.util.module_from_spec(spec)
spec.loader.exec_module(check_jmeter)

HEADER = "timeStamp,elapsed,label,responseCode,responseMessage,threadName,dataType,success,failureMessage\n"


def write_jtl(tmp_path: Path, rows: list[tuple[int, bool]]) -> Path:
    lines = [f"1,{elapsed},POST /analyze/text,200,OK,t,text,{str(ok).lower()},\n" for elapsed, ok in rows]
    path = tmp_path / "results.jtl"
    path.write_text(HEADER + "".join(lines), encoding="utf-8")
    return path


def test_summarize_computes_p95_and_error_rate(tmp_path):
    rows = [(10, True)] * 18 + [(400, True), (900, False)]
    stats = check_jmeter.summarize(write_jtl(tmp_path, rows))
    assert stats["requests"] == 20
    assert stats["error_rate"] == 0.05
    assert stats["p95_ms"] == 400
    assert stats["max_ms"] == 900


def test_passes_when_under_thresholds(tmp_path, capsys):
    jtl = write_jtl(tmp_path, [(5, True)] * 100)
    assert check_jmeter.main([str(jtl)]) == 0
    assert "Seuils respectés" in capsys.readouterr().out


def test_fails_on_errors(tmp_path):
    jtl = write_jtl(tmp_path, [(5, True)] * 90 + [(5, False)] * 10)
    assert check_jmeter.main([str(jtl)]) == 1


def test_fails_on_slow_responses(tmp_path):
    jtl = write_jtl(tmp_path, [(800, True)] * 100)
    assert check_jmeter.main([str(jtl), "--max-p95-ms", "500"]) == 1


def test_empty_results_is_an_error(tmp_path):
    jtl = tmp_path / "vide.jtl"
    jtl.write_text(HEADER, encoding="utf-8")
    try:
        check_jmeter.summarize(jtl)
    except SystemExit as exc:
        assert "vide" in str(exc)
    else:
        raise AssertionError("SystemExit attendu")
