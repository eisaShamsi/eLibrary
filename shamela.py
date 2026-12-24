"""Build a local title index from the 40 public category lists at shamela.ws."""
import html
import json
import re
import sys
import time
import urllib.request
from pathlib import Path

def label(value):
    return " ".join(html.unescape(re.sub("<[^>]*>", "", value)).split())

books = {}
for category in range(1, 41):
    if len(sys.argv) > 1:
        page = (Path(sys.argv[1]) / f"cat{category}").read_text(encoding="utf8")
    else:
        time.sleep(1)
        with urllib.request.urlopen(f"https://shamela.ws/category/{category}", timeout=40) as response:
            page = response.read().decode()
    rows = re.findall(r'<li class="book_item">(.*?)</li>', page, re.S)
    if not rows:
        raise ValueError(category)
    for row in rows:
        key, title = re.search(r'/book/(\d+)" class="book_title">(.*?)</a>', row, re.S).groups()
        author = re.search(r'class="book-author">(.*?)</a>', row, re.S)
        books[int(key)] = [label(title), label(author[1]) if author else ""]

print(len(books))
Path("shamela.json").write_text("[\n"+",\n".join(json.dumps([k,*books[k]],ensure_ascii=False) for k in sorted(books))+"\n]\n",encoding="utf8")
