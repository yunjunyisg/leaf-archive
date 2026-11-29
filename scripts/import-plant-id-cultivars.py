"""Import cultivar names and source anchors from downloaded ICPS genus pages."""
import argparse
import html
import json
import re
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("pages", type=Path)
args = parser.parse_args()
genera = ("Byblis", "Cephalotus", "Darlingtonia", "Dionaea", "Drosera", "Heliamphora", "Nepenthes", "Pinguicula", "Sarracenia", "Utricularia")
registry = {}
for genus in genera:
    data = (args.pages / (genus.lower() + ".html")).read_bytes()
    text = data.decode("utf-8", errors="surrogateescape")
    text = re.sub(r"[\udc80-\udcff]", lambda match: match[0].encode("utf-8", "surrogateescape").decode("cp1252", errors="replace"), text)
    expected = re.search(r"<h2>(\d+) cultivars? found", text)
    matches = re.findall(r'<td valign="top" nowrap><b>([^<>]*)</b></td>\s*<td[^>]*>[^<]*<br\s*/?>\s*<a aria-controls="(collapse\d+)"', text)
    if not expected or len(matches) != int(expected[1]):
        raise SystemExit(f"{genus}: registry structure changed ({len(matches)} records)")
    registry[genus] = [[html.unescape(name).strip(), anchor] for name, anchor in matches]
target = Path("apps/plant-id/knowledge/cultivar-register.json")
target.write_text(json.dumps(registry, ensure_ascii=False, separators=(",", ":")) + "\n")
print(sum(map(len, registry.values())), "ICPS entries")
