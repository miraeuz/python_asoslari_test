# -*- coding: utf-8 -*-
"""Browser checks against the built app (vite preview). Run by CI:  python3 e2e/e2e.py"""
import json, os, re, sys, time
from urllib.parse import parse_qs
from playwright.sync_api import sync_playwright, expect

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = os.environ.get("APP_URL", "http://localhost:4173/ci/")
AK = os.environ.get("ATTEMPT_KEY", "pa-asos:attempt:v2")
CK = os.environ.get("CODE_KEY", "pa-asos:code:v1")
TOTAL = int(os.environ.get("TOTAL_POINTS", "140"))
EXAM = json.load(open(f"{ROOT}/src/data/exam.json"))
SAMPLE = json.load(open(f"{ROOT}/src/data/sample.json"))
SOL = json.load(open(f"{ROOT}/e2e/solutions.json"))
QE = {q["id"]: q for q in EXAM["questions"]}
QS = {q["id"] + 10000: q for q in SAMPLE["questions"]}
fails, passed = [], []


def check(name, cond, extra=""):
    (passed if cond else fails).append(name)
    print(("  ok   " if cond else "  FAIL ") + name + (f"  [{extra}]" if (extra and not cond) else ""), flush=True)


class TG:
    def __init__(self):
        self.messages, self.docs = [], []

    def handler(self, route):
        req = route.request
        body = req.post_data or ""
        if "sendMessage" in req.url:
            self.messages.append(parse_qs(body).get("text", [""])[0])
        elif "sendDocument" in req.url:
            self.docs.append(body)
        route.fulfill(status=200, headers={"access-control-allow-origin": "*", "content-type": "application/json"}, body='{"ok":true,"result":{}}')

    def last_code(self):
        for _ in range(100):
            if any("Imtihon kodi" in m for m in self.messages):
                break
            time.sleep(0.1)
        for m in reversed(self.messages):
            r = re.search(r"Imtihon kodi: (\d{6})", m)
            if r:
                return r.group(1)


def new_ctx(p, tg):
    b = p.chromium.launch(args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": 1440, "height": 900})
    pg = ctx.new_page()
    pg.route("https://api.telegram.org/**", tg.handler)
    pg.on("pageerror", lambda e: fails.append(f"PAGE ERROR {e}"))
    pg.on("console", lambda m: print("CONSOLE", m.type, m.text[:200]) if m.type == "error" else None)
    pg.on("requestfailed", lambda r: print("REQFAIL", r.url[:160]))
    return b, ctx, pg


def attempt(pg, exam_id):
    raw = pg.evaluate(f"localStorage.getItem('{AK}:{exam_id}')")
    return json.loads(raw)["attempt"] if raw else None


def fill_names(pg):
    pg.fill("#first", "Ali")
    pg.fill("#last", "Valiyev")
    pg.check("input[type=checkbox]")


def select_card(pg, text):
    try:
        pg.get_by_role("radio").filter(has_text=text).first.click(timeout=15000)
    except Exception:
        print("PAGE URL:", pg.url); print("BODY:", pg.inner_text("body")[:1500]); raise


def correct_answer(q):
    t, ans = q["type"], q["correct_answer"]
    if t == "multiple_choice":
        return {"kind": "multi", "values": ans}
    if t in ("single_choice", "true_false", "find_line"):
        return {"kind": "choice", "value": ans}
    return {"kind": "text", "value": ans}


def wrong_answer(q, order):
    t, ans = q["type"], q["correct_answer"]
    if t == "single_choice":
        return {"kind": "choice", "value": next(k for k in order if k != ans)}
    if t == "multiple_choice":
        return {"kind": "multi", "values": [next(k for k in order if k not in ans)]}
    if t == "true_false":
        return {"kind": "choice", "value": "False" if ans == "True" else "True"}
    if t == "find_line":
        n = len(q["code"].split("\n"))
        return {"kind": "choice", "value": str(1 if ans != "1" else n)}
    if t == "order":
        return {"kind": "text", "value": ",".join(reversed(ans.split(",")))}
    if t == "match":
        return {"kind": "text", "value": ",".join(p[0] + "1" for p in ans.split(","))}
    return {"kind": "text", "value": "zzz"}


def ui_answer(pg, q, qid, order):
    """Answer one question the way a student would, using the real controls."""
    t, ans = q["type"], q["correct_answer"]
    if t == "order":
        text = {o[0]: o[3:] for o in q["options"]}
        for k in ans.split(","):
            pg.get_by_role("button", name=text[k].strip(), exact=True).first.click()
    elif t == "match":
        keys = [p[0] for p in ans.split(",")]
        for p_ in ans.split(","):
            pg.select_option(f"#q{qid}-m-{p_[0]}", p_[1:])
    elif t == "find_line":
        pg.get_by_role("radio").nth(int(ans) - 1).click()
    elif t == "single_choice":
        pg.keyboard.press("abcd"[order.index(ans)])
    elif t == "true_false":
        pg.keyboard.press("t" if ans == "True" else "f")
    elif t == "multiple_choice":
        for k in ans:
            pg.keyboard.press("abcd"[order.index(k)])
    else:
        pg.fill(f"#q{qid}-input", ans)


def main():
    with sync_playwright() as p:
        # ───────── 1. new question types through the real UI (sample mode, instant feedback) ─────────
        print("1. New question types in the UI")
        tg = TG(); b, ctx, pg = new_ctx(p, tg)
        pg.goto(URL); select_card(pg, "mashq"); fill_names(pg)
        pg.get_by_role("button", name="Mashqni boshlash").click()
        pg.wait_for_selector("[data-question-id]")
        a = attempt(pg, "sample")
        picks = []
        for t in ("order", "match", "find_line", "single_choice", "output", "fill_blank", "true_false"):
            ids = [i for i, q in QS.items() if q["type"] == t][:2 if t in ("order", "match", "find_line") else 1]
            picks += ids
        part = a["parts"][0]
        part["itemIds"] = picks
        part["cursor"] = 0
        part["optionOrders"] = {}
        for i in picks:
            q = QS[i]
            if q.get("options"):
                keys = [o[0] for o in q["options"]]
                part["optionOrders"][str(i)] = list(reversed(keys))  # never the canonical order
        a["answers"], a["visited"], a["checked"] = {}, {}, {}
        seed_js = json.dumps(json.dumps({"v": 1, "attempt": a}))
        pg.add_init_script("if(!sessionStorage.getItem('seeded')){sessionStorage.setItem('seeded','1');localStorage.setItem('" + AK + ":sample'," + seed_js + ");}")
        pg.reload()
        if pg.get_by_role("button", name="Davom etish").count():
            pg.get_by_role("button", name="Davom etish").first.click()
        pg.wait_for_selector("[data-question-id]")
        for n, qid in enumerate(picks):
            q = QS[qid]
            order = part["optionOrders"].get(str(qid), [])
            pg.wait_for_selector(f'[data-question-id="{qid}"]')
            check(f"ui: question {n+1} ({q['type']}) is shown", pg.locator(f'[data-question-id="{qid}"]').count() == 1)
            # wrong first (to see the correct answer revealed), then retry and answer properly
            if q["type"] in ("order", "match", "find_line"):
                if q["type"] == "order":
                    first = q["options"][0][3:]
                    # pick lines in reversed canonical order → wrong
                    text = {o[0]: o[3:] for o in q["options"]}
                    for k in reversed(q["correct_answer"].split(",")):
                        pg.get_by_role("button", name=text[k].strip(), exact=True).first.click()
                elif q["type"] == "match":
                    for p_ in q["correct_answer"].split(","):
                        pg.select_option(f"#q{qid}-m-{p_[0]}", "1")
                else:
                    wrong = "1" if q["correct_answer"] != "1" else str(len(q["code"].split("\n")))
                    pg.get_by_role("radio").nth(int(wrong) - 1).click()
                pg.get_by_role("button", name="Tekshirish").click()
                expect(pg.get_by_role("status").filter(has_text="Notoʻgʻri").first).to_be_visible()
                check(f"ui: wrong {q['type']} answer is rejected and the right one is shown", pg.get_by_text("Toʻgʻri javob:").count() == 1)
                pg.get_by_role("button", name="Qayta urinish").click()
            ui_answer(pg, q, qid, order)
            pg.get_by_role("button", name="Tekshirish").click()
            expect(pg.get_by_role("status").filter(has_text="Toʻgʻri!").first).to_be_visible()
            check(f"ui: correct {q['type']} answer accepted", True)
            if n < len(picks) - 1:
                pg.get_by_role("button", name="Keyingi savol").click()
        ctx.close(); b.close()

        # ───────── 2. exam: exact scores incl. new types and all 20 problems (hidden tests) ─────────
        for scenario in ("perfect", "flawed"):
            print(f"2. Exact score — {scenario}")
            tg = TG(); b, ctx, pg = new_ctx(p, tg)
            pg.goto(URL); select_card(pg, "Imtihon"); fill_names(pg)
            pg.get_by_role("button", name="Kod yuborish").click(); time.sleep(0.8)
            pg.fill("#otp", tg.last_code()); pg.get_by_role("button", name="Kodni tasdiqlab boshlash").click()
            pg.wait_for_selector("[data-question-id]")
            a = attempt(pg, "exam")
            check(f"{scenario}: 3 parts 50/50/20 items", [len(x["itemIds"]) for x in a["parts"]] == [50, 50, 20], str([len(x["itemIds"]) for x in a["parts"]]))
            fams = [QE[i]["family"] for x in a["parts"][:2] for i in x["itemIds"]]
            check(f"{scenario}: one member per question family", len(fams) == len(set(fams)))
            for pi_ in (0, 1):
                cnt = {t_: sum(1 for i in a["parts"][pi_]["itemIds"] if QE[i]["type"] == t_) for t_ in ("order", "match", "find_line")}
                check(f"{scenario}: part {pi_ + 1} has at least 2 of each new type", all(v >= 2 for v in cnt.values()), str(cnt))
            expected_q, wrong_prob = 0, []
            for pi, part in enumerate(a["parts"]):
                for n, iid in enumerate(part["itemIds"]):
                    key = f"{part['id']}:{iid}"
                    if pi < 2:
                        q = QE[iid]
                        order = part["optionOrders"].get(str(iid), [])
                        mode = "ok"
                        if scenario == "flawed":
                            if n in (3, 20, 30): mode = "wrong"
                            if (pi, n) == (1, 12): mode = "empty"
                            if (pi, n) == (0, 7) and q["type"] != "order": mode = "ok"
                        if mode == "ok": a["answers"][key] = correct_answer(q); expected_q += 1
                        elif mode == "wrong": a["answers"][key] = wrong_answer(q, order)
                    else:
                        sol = SOL["exam"][str(iid)]
                        if scenario == "flawed":
                            if n in (2, 11):
                                po = next(x for x in EXAM["practical_problems"] if x["id"] == iid)
                                sol = f'print({json.dumps(po["output_example"])})\n'; wrong_prob.append(n)  # passes the example only
                            elif n == 7: sol = "print(0)\n"; wrong_prob.append(n)
                            elif n == 15: sol = "# Yechimingizni shu yerga yozing\n"; wrong_prob.append(n)
                        a["code"][key] = sol
            exp_points = expected_q + (20 - len(wrong_prob)) * 2
            exp_pct = round(exp_points * 100 / TOTAL)
            now = int(time.time() * 1000)
            for pt in a["parts"]:
                pt.update(status="submitted", activeSince=None, remainingMs=1_800_000, submittedAt=now, startedAt=pt.get("startedAt") or now)
            a["phase"] = "results"; a["finishedAt"] = now
            seed_js = json.dumps(json.dumps({"v": 1, "attempt": a}))
            pg.add_init_script("if(!sessionStorage.getItem('seeded')){sessionStorage.setItem('seeded','1');localStorage.setItem('" + AK + ":exam'," + seed_js + ");}")
            pg.reload()
            pg.get_by_role("button", name="Natijani koʻrish").click()
            pg.wait_for_selector(f"text=/\\d+ \\/ {TOTAL} ball/", timeout=300_000)
            pg.wait_for_selector("text=Natija Telegramga yuborildi", timeout=300_000)
            time.sleep(3)
            txt = pg.locator("main").inner_text()
            check(f"{scenario}: results show {exp_points} / {TOTAL} ball", f"{exp_points} / {TOTAL} ball" in txt, re.sub(r"\s+", " ", txt)[:300])
            check(f"{scenario}: results show {exp_pct}%", f"{exp_pct}%" in txt, re.sub(r"\s+", " ", txt)[:400])
            msg = next((m for m in tg.messages if "ball" in m), "")
            check(f"{scenario}: Telegram summary has {exp_points}/{TOTAL}", f"{exp_points}/{TOTAL}" in msg, msg)
            check(f"{scenario}: result.json sent as a document", len(tg.docs) == 1)
            ctx.close(); b.close()

        # ───────── 3. sample problems ─────────
        print("3. Sample problem checking")
        tg = TG(); b, ctx, pg = new_ctx(p, tg)
        pg.goto(URL); select_card(pg, "mashq"); fill_names(pg)
        pg.get_by_role("button", name="Mashqni boshlash").click(); pg.wait_for_selector("[data-question-id]")
        for _ in range(2):
            pg.get_by_role("button", name=re.compile(r"-qismni topshirish")).first.click()
            pg.get_by_role("button", name=re.compile(r"Ha, \d-qismni topshirish")).click()
            pg.wait_for_selector("text=Ajoyib, davom etamiz.")
            pg.get_by_role("button", name=re.compile(r"-qismni boshlash")).click()
        pg.wait_for_selector("text=Amaliy masala")
        a = attempt(pg, "sample")
        check("sample: part 3 has 6 problems", len(a["parts"][2]["itemIds"]) == 6)
        ed = pg.get_by_label(re.compile("yechim kodi"))
        time.sleep(3.6)
        for n in range(6):
            a = attempt(pg, "sample"); pid = a["parts"][2]["itemIds"][a["parts"][2]["cursor"]]
            ed.fill("print('xato')")
            pg.get_by_role("button", name="Tekshirish").click()
            pg.wait_for_selector("text=/Testlar: \\d+ \\/ \\d+ oʻtdi/", timeout=120_000)
            ed.fill(SOL["sample"][str(pid - 10000)])
            pg.get_by_role("button", name="Tekshirish").click()
            pg.wait_for_selector("text=Barcha testlar oʻtdi", timeout=120_000)
            check(f"sample problem {pid - 10000}: reference solution passes ALL tests", True)
            if n < 5:
                pg.get_by_role("button", name="Keyingi savol").click()
                time.sleep(3.6)  # autosave interval
        ctx.close(); b.close()

    print(f"\nPASSED {len(passed)}  FAILED {len(fails)}")
    for f in fails:
        print("  ✗", f)
    return 1 if fails else 0


sys.exit(main())
