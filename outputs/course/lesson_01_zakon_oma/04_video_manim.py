"""
Урок 01 — Закон Ома. Видеоанимация (Manim Community Edition).

Сборка:
    manim -pql 04_video_manim.py LessonScene
Результат: media/videos/.../LessonScene.mp4 (720p, low quality — быстрый рендер)

Zero-Cost Stack: Manim (GPLv3, open source) — без платных API.
Зависимости: pip install manim   (+ ffmpeg в PATH)
"""

from manim import *

# ── Палитра (в стиле тёмной темы курса) ──────────────────────────────
BG = "#0d1117"
BLUE = "#58a6ff"
GREEN = "#3fb950"
YELLOW = "#d29922"
RED = "#f85149"
GRAY = "#8b949e"


class LessonScene(Scene):
    def construct(self):
        self.camera.background_color = BG

        # ── 1. Заголовок (0:00–0:05) ─────────────────────────────────
        title = Text("Закон Ома", font_size=56, color=BLUE)
        sub = Text("I = U / R", font_size=40, color=WHITE)
        sub.next_to(title, DOWN, buff=0.4)
        self.play(Write(title), run_time=1.2)
        self.play(FadeIn(sub, shift=UP), run_time=0.8)
        self.wait(1.5)
        self.play(FadeOut(title), FadeOut(sub))

        # ── 2. Схема: батарейка + резистор (0:05–0:20) ───────────────
        battery = self._battery()
        wire1 = Line(LEFT * 4.5 + UP * 1.5, LEFT * 1.5 + UP * 1.5, color=GRAY)
        resistor = self._resistor().next_to(wire1, RIGHT, buff=0)
        wire2 = Line(resistor.get_right(), RIGHT * 4.5 + UP * 1.5, color=GRAY)
        wire3 = Line(RIGHT * 4.5 + UP * 1.5, RIGHT * 4.5 + DOWN * 1.5, color=GRAY)
        wire4 = Line(RIGHT * 4.5 + DOWN * 1.5, LEFT * 4.5 + DOWN * 1.5, color=GRAY)
        wire5 = Line(LEFT * 4.5 + DOWN * 1.5, LEFT * 4.5 - UP * -0.0 + DOWN * 1.5, color=GRAY)
        wire5 = Line(LEFT * 4.5 + DOWN * 1.5, LEFT * 4.5 + UP * 1.5 - UP * 3.0, color=GRAY)
        circuit = VGroup(battery, wire1, resistor, wire2, wire3, wire4)

        # батарейка «сшивается» с контуром
        battery.move_to(LEFT * 4.5)
        self.play(Create(circuit), run_time=2.5)

        lbl_u = Text("U = 12 В", font_size=28, color=BLUE).next_to(battery, LEFT, buff=0.3)
        lbl_r = Text("R = 1 кОм", font_size=28, color=YELLOW).next_to(resistor, UP, buff=0.3)
        self.play(FadeIn(lbl_u), FadeIn(lbl_r))

        # ── 3. Бегущие шарики = ток (0:20–0:35) ──────────────────────
        dots = VGroup()
        path = VGroup(wire1, resistor, wire2, wire3, wire4)
        for _ in range(6):
            d = Dot(radius=0.07, color=GREEN)
            dots.add(d)
        self.play(*[FadeIn(d) for d in dots])

        # цикл движения: параметризуем по периметру контура
        corners = [
            LEFT * 4.5 + UP * 1.5, LEFT * 1.5 + UP * 1.5,
            resistor.get_right(), RIGHT * 4.5 + UP * 1.5,
            RIGHT * 4.5 + DOWN * 1.5, LEFT * 4.5 + DOWN * 1.5,
            LEFT * 4.5 + UP * 1.5,
        ]
        segments = [Line(corners[i], corners[i + 1]) for i in range(len(corners) - 1)]
        lengths = [s.get_length() for s in segments]
        total = sum(lengths)

        def point_at(dist: float):
            d = dist % total
            for seg, L in zip(segments, lengths):
                if d <= L:
                    return seg.point_from_proportion(d / L)
                d -= L
            return segments[-1].get_end()

        # ток = 9 мА: движение умеренное
        for t in np.arange(0, 4.0, 1 / 30):
            for i, dot in enumerate(dots):
                dot.move_to(point_at(t * 2.0 + i * total / len(dots)))
            self.wait(1 / 30)

        # ── 4. Формула и подпись тока (0:35–0:50) ────────────────────
        formula = MathTex(r"I = \frac{U}{R} = \frac{12\,\text{В}}{1000\,\Omega}"
                          r" = 0{,}012\,\text{А} = 12\,\text{мА}",
                          font_size=36, color=GREEN)
        formula.to_edge(DOWN, buff=0.6)
        self.play(Write(formula), run_time=2.0)

        ammeter = self._meter("A", GREEN).next_to(segments[2], DOWN, buff=0.6)
        self.play(FadeIn(ammeter))
        self.wait(2.5)

        # ── 5. Делитель: два резистора (0:50–1:15) ───────────────────
        self.play(*[FadeOut(m) for m in [dots, ammeter, lbl_u, lbl_r]],
                  FadeOut(circuit), FadeOut(formula))

        v12 = self._battery().move_to(LEFT * 5)
        r1 = self._resistor().rotate(PI / 2).move_to(UP * 1.5 + LEFT * 1.5)
        r2 = self._resistor().rotate(PI / 2).move_to(DOWN * 0.5 + LEFT * 1.5)
        top = Line(v12.get_top(), r1.get_top(), color=GRAY)
        mid = Line(r1.get_bottom(), r2.get_top(), color=GRAY)
        bot = Line(r2.get_bottom(), v12.get_bottom(), color=GRAY)
        right1 = Line(r1.get_top(), RIGHT * 3, color=GRAY)
        right2 = Line(r1.get_bottom(), RIGHT * 3, color=GRAY)
        right3 = Line(r2.get_bottom(), RIGHT * 3, color=GRAY)
        divider = VGroup(v12, top, r1, mid, r2, bot, right1, right2, right3)
        self.play(Create(divider), run_time=2.0)

        m1 = self._meter("V", BLUE).move_to(RIGHT * 2 + UP * 0.5)
        m2 = self._meter("V", YELLOW).move_to(RIGHT * 4 + UP * 0.5)
        t1 = Text("9.02 В", font_size=26, color=BLUE).next_to(m1, UP, buff=0.2)
        t2 = Text("2.98 В", font_size=26, color=YELLOW).next_to(m2, UP, buff=0.2)
        self.play(FadeIn(m1), FadeIn(t1))
        self.play(FadeIn(m2), FadeIn(t2))

        check = MathTex(r"9{,}02 + 2{,}98 = 12{,}0\ \text{В}\ \checkmark",
                        font_size=34, color=GREEN)
        check.to_edge(DOWN, buff=0.6)
        self.play(Write(check))
        self.wait(3.0)

        # ── 6. Финал (1:15–1:25) ─────────────────────────────────────
        self.play(*[FadeOut(m) for m in [divider, m1, m2, t1, t2, check]])
        outro = Text("Практикуйся: измеряй, считай, проверяй.",
                     font_size=34, color=GRAY)
        self.play(FadeIn(outro))
        self.wait(2.0)
        self.play(FadeOut(outro))

    # ── элементы схемы ────────────────────────────────────────────────
    @staticmethod
    def _battery():
        """Символ батареи: длинная линия = плюс."""
        plus = Line(LEFT * 0.1, RIGHT * 0.1 + UP * 0.5, color=BLUE).scale(2, about_edge=RIGHT)
        plate1 = Line(UP * 0.45, DOWN * 0.45, color=BLUE).set_stroke(width=4)
        plate2 = Line(UP * 0.2, DOWN * 0.2, color=BLUE).set_stroke(width=4).shift(RIGHT * 0.25)
        cap1 = Line(LEFT * 0.5 + UP * 0.45, LEFT * 0.5 + UP * 0.45, color=GRAY)
        return VGroup(plate1, plate2).set(width=1.4)

    @staticmethod
    def _resistor():
        """Зигзаг-резистор (Европа)."""
        pts, x = [], -0.8
        pts.append(LEFT * 0.8)
        for i in range(7):
            x += 0.2
            y = 0.22 if i % 2 == 0 else -0.22
            if 0 < i < 6:
                pts.append(RIGHT * x + UP * y)
        pts.append(RIGHT * 0.8)
        poly = VMobject(color=YELLOW)
        poly.set_points_smoothly([np.array([p[0], p[1], 0]) for p in pts])
        poly.set_stroke(width=4)
        return poly

    @staticmethod
    def _meter(letter, color):
        c = Circle(radius=0.45, color=color).set_stroke(width=3)
        t = Text(letter, font_size=30, color=color).move_to(c)
        return VGroup(c, t)
