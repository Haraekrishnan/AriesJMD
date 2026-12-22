// The scene uses the same coordinates as the approved 1736 x 906 preview.
export function mountFestival(canvas, mode, header = false) {
  const c = canvas.getContext("2d");
  if (!c) return () => {};
  const pi = Math.PI,
    { sin, cos } = Math;
  let t = 0,
    aspect = 1,
    depth = 0;
  let paused = document.documentElement.dataset.festivalPaused === "true";
  function onPause() {
    paused = document.documentElement.dataset.festivalPaused === "true";
    sync();
  }
  function dot(x, y, r, color) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, pi * 2);
    c.fill();
  }
  function glow(x, y, r, col, a) {
    let g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col);
    g.addColorStop(1, col + "00");
    c.save();
    c.globalAlpha *= a;
    dot(x, y, r, g);
    c.restore();
  }
  function line(x, y, X, Y, col, w) {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(X, Y);
    c.stroke();
  }
  function path(d, col) {
    c.fillStyle = col;
    c.fill(new Path2D(d));
  }
  function at(x, y, s, r, f) {
    c.save();
    c.translate(x, y);
    c.scale(depth++ === 0 ? s * aspect : s, s);
    c.rotate(r);
    f();
    depth--;
    c.restore();
  }
  function star(x, y, s) {
    at(x, y, s, 0, () => {
      glow(0, 0, 14, "#ffbd30", 0.7);
      path("M0 -9L2 -2L9 0L2 2L0 9L-2 2L-9 0L-2 -2Z", "#fff9bc");
    });
  }
  function winter() {
    for (let i = 0; i < 59; i++) {
      let x = 239 + ((i * 197) % 1458) + 20 * sin(t * 0.7 + i),
        y = 60 + 846 * ((i * 0.618 + t / (12 + (i % 12))) % 1);
      c.globalAlpha = y < 390 ? 0.22 : 0.66;
      at(x, y, 0.4 + (i % 6) * 0.11, i + t * 0.4, () => {
        for (let j = 0; j < 6; j++) {
          c.rotate(pi / 3);
          line(0, 0, 0, 7, "#87b5d7", 1.4);
          line(0, 4, 2, 6, "#87b5d7", 1);
          line(0, 4, -2, 6, "#87b5d7", 1);
        }
        dot(0, 0, 2, "white");
      });
    }
    c.globalAlpha = 1;
    star(296, 729, 1.5 + 0.4 * sin(t * 3));
    for (let i = 0; i < 15; i++)
      star(
        296 + sin(i * 4) * (8 + i * 2),
        754 + i * 6,
        0.45 + 0.35 * sin(t * 3 + i * 4),
      );
    for (let i = 0; i < 7; i++) {
      let p = (i / 7 + t / 5) % 1;
      glow(
        1634 + 30 * p + 6 * sin(p * 9),
        777 - 80 * p,
        6 + p * 16,
        "#a2bcd0",
        0.45 * (1 - p),
      );
    }
    let k = (t / 21 + 0.36) % 1;
    c.globalAlpha = Math.min(1, k * 12, (1 - k) * 12);
    at(
      325 + k * 1230,
      804 - 80 * sin(k * pi) + 6 * sin(t * 2),
      0.87,
      -0.06 * cos(k * pi),
      () => {
        for (let i = 0; i < 14; i++)
          star(
            -i * 10,
            sin(i * 0.5 + t * 3) * 5,
            (1 - i / 14) * (0.6 + 0.35 * sin(i + t * 6)),
          );
        line(1, 8, 86, 8, "#c3841d", 3);
        line(70, 8, 86, 0, "#c3841d", 3);
        dot(14, -20, 18, "#28664d");
        dot(41, -24, 15, "#c61d30");
        dot(43, -43, 11, "#ffe0b1");
        dot(46, -36, 9, "white");
        path("M28 -48Q34 -73 55 -49L21 -54Z", "#bd1929");
        dot(21, -54, 4, "white");
        path("M0 -28Q35 -8 80 -24L67 2H17Z", "#b21d2d");
        line(8, -20, 72, -14, "#f9b03d", 3);
        for (let j = 0; j < 2; j++)
          at(126 + j * 78, -22 - j * 9 + 3 * sin(t * 5 + j), 1, 0, () => {
            line(-60, 6, 15, -3, "#ab6936", 1.5);
            for (let h of [-1, 1])
              for (let q of [-1, 1]) {
                let a = h * 10 + q * 10 * sin(t * 6 + j);
                line(h * 11, 3, a, 14, "#80412a", 4);
                line(
                  a,
                  14,
                  a + h * 9,
                  21 - 5 * q * cos(t * 6 + j),
                  "#67391f",
                  3,
                );
              }
            path(
              "M-24 -8Q-10 -5 9 -9L19 -24L26 -21L19 3Q-9 16 -24 -8",
              "#975332",
            );
            dot(24, -23, 8, "#995229");
            dot(32, -21, 4, "#cf2731");
            dot(26, -25, 1.4, "#20161a");
            line(21, -29, 14, -43, "#774522", 2);
            line(17, -36, 8, -37, "#774522", 2);
            line(18, -35, 21, -42, "#774522", 2);
            line(13, -14, 23, -9, "#d82530", 4);
            dot(19, -8, 3, "#ffc34e");
          });
      },
    );
    c.globalAlpha = 1;
  }
  function diwali() {
    [269, 318, 366, 1557, 1619, 1680].forEach((x, i) =>
      at(
        x,
        i % 3 === 1 ? 802 : 811,
        i % 3 === 1 ? 1 : 0.76,
        0.09 * sin(9 * t + i),
        () => {
          glow(0, -12, 44 + 6 * sin(t * 5 + i), "#ffa600", 0.64);
          c.scale(1, 0.96 + 0.14 * sin(t * 8 + i) + 0.09 * cos(t * 17));
          path("M0 0Q-11 -3 1 -29Q11 -5 0 0", "#ffae17");
          path("M0 0Q-7 -4 1 -21Q7 -5 0 0", "#fffce3");
        },
      ),
    );
    for (let i = 0; i < 6; i++) {
      let p = (t / (15 + i) + i * 0.381) % 1;
      c.globalAlpha = 0.9 * Math.min(1, p * 6, (1 - p) * 6);
      at(
        504 + i * 181 + 25 * sin(t * 0.55 + i),
        920 - 310 * p,
        0.6 + (i % 3) * 0.22,
        0.08 * sin(t + i),
        () => {
          glow(0, 0, 60, "#ffb236", 0.5);
          path(
            "M-11 -22H11L21 -4L10 19H-10L-21 -4Z",
            i % 2 ? "#d9463a" : "#eb8019",
          );
          path("M-6 -22H6L11 -4L5 19H-5L-11 -4Z", "#ffc33a");
          line(-21, -4, 21, -4, "#ffdd77", 2);
          glow(0, 0, 19, "#fffdb0", 0.94);
          for (let j = -2; j <= 2; j++)
            line(
              j * 4,
              19,
              j * 4 + 3 * sin(t * 3 + j),
              32 + 4 * cos(j),
              "#cc6521",
              2,
            );
        },
      );
    }
    for (let i = 0; i < 40; i++) {
      let p = (t / 7 + i * 0.618) % 1;
      c.globalAlpha = sin(pi * p);
      dot(
        252 + ((i * 169) % 1420) + 13 * sin(i + t),
        890 - p * 390,
        1 + (i % 3) * 0.5,
        "#eda528",
      );
    }
    c.globalAlpha = 1;
  }
  function newyear() {
    at(303, 826, 1, (t * pi) / 30, () => line(0, 3, 0, -22, "#ffdb76", 1.7));
    for (let j = 0; j < 4; j++) {
      let x = [1523, 1645, 494, 1330][j],
        y = [694, 711, 675, 698][j],
        p = (t / 5 + j * 0.28 + 0.33) % 1,
        col = ["#d68b0d", "#2870b9", "#ca5d71", "#138893"][j];
      if (p < 0.2) {
        let h = 839 - (839 - y) * p * 5;
        line(x, h, x, h + 25, col, 2);
        star(x, h, 1);
        continue;
      }
      let a = (p - 0.2) * 1.25;
      c.globalAlpha = Math.pow(1 - a, 1.6);
      for (let i = 0; i < 44; i++) {
        let r = (1 - Math.exp(-4 * a)) * (72 + (i % 3) * 22),
          angle = i * 2.4 + t * 0.018,
          dx = r * cos(angle),
          dy = r * sin(angle);
        let X = x + dx,
          Y = y + dy + 85 * a * a;
        line(X, Y, X - dx * 0.115, Y - dy * 0.115 - 12 * a, col, 1.8);
        dot(X, Y, 2.3, col);
        if (i % 6 === 0) star(X, Y, 0.7);
        if (j < 2)
          line(X, 862 + (Y - y) * 0.11, X + 7, 862 + (Y - y) * 0.11, col, 0.8);
      }
      c.globalAlpha = 1;
    }
    for (let i = 0; i < 32; i++) {
      let p = (i * 0.618 + t / 13) % 1;
      c.globalAlpha = 0.75 * sin(pi * p);
      at(
        260 + ((i * 277) % 1420) + 21 * cos(t + i),
        395 + p * 520,
        1,
        t * 2 + i,
        () => {
          c.fillStyle = ["#bb8616", "#426ea4", "#e8ab49"][i % 3];
          c.fillRect(-2, -4, 4 * cos(t * 3 + i), 9);
        },
      );
    }
    c.globalAlpha = 1;
  }
  function oval(x, y, a, b, r, color) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, a, b, r, 0, 2 * pi);
    c.fill();
  }
  function flower(x, y, s, hue) {
    at(x, y, s, 0, () => {
      for (let n = 0; n < 12; n++) {
        c.rotate(pi / 6);
        oval(0, -4, 2.4, 4, 0, n % 2 ? hue : "#ffba1a");
      }
      dot(0, 0, 3, "#941f23");
      dot(0, 0, 1.5, "#ffd648");
    });
  }
  function bauble(x, y, scale, color) {
    at(x, y, scale, 0.13 * sin(t * 1.5 + x), () => {
      line(0, 0, 0, 24, "#c99c49", 1);
      dot(0, 34, 11, "#955517");
      dot(0, 33, 10.6, color);
      glow(-4, 29, 8, "#fffdda", 0.88);
      line(-10, 34, 10, 34, "#f4c867", 1.7);
      line(-9, 37, 9, 37, "#fff5bc", 0.8);
      line(-3, 22, 3, 22, "#c18d2e", 4);
      star(0, 34, 0.48);
    });
  }
  function garland() {
    const colors = [
      ["#b22236", "#19634f", "#d9a339"],
      ["#f36a14", "#ac1749", "#ffa300"],
      ["#123970", "#cf8d1b", "#398eaa"],
      ["#ed8214", "#145933", "#ffbb00"],
    ][mode];
    for (let j = 0; j < 4; j++) {
      const start = 655 + j * 192;
      for (let i = 0; i <= 32; i++) {
        let x = start + 6 * i,
          y = 58 + sin((pi * i) / 32) * (j === 1 || j === 2 ? 19 : 29),
          col = colors[(i + j) % 3];
        if (mode === 0) {
          oval(x, y, 9, 3.8, 0.55 * sin(i * 2), "#205c44");
          oval(x, y - 3, 7, 2, -0.7, "#408663");
          if (i % 4 === 0) {
            dot(x, y + 1, 3.5, col);
            star(x, y + 1, 0.7 + 0.4 * sin(t * 3 + i + j));
          }
        } else if (mode === 2) {
          dot(x, y, 1.6, "#b78123");
          dot(x, y + sin((i * pi) / 32) * 7, 1, "#eaba46");
          if (i % 6 === 0) star(x, y, 0.8 + 0.5 * sin(t * 3 + i));
        } else {
          if (i % 4 === 0)
            at(x, y, 1, 0.22 * sin(t * 1.7 + j + i), () => {
              path(
                "M0 0Q-8 10 2 22Q10 7 0 0",
                mode === 3 ? "#337733" : "#85414a",
              );
              line(0, 2, 2, 18, "#dcba55", 0.9);
            });
          flower(x, y, 0.85, i % 5 ? "#f17011" : "#bc2146");
        }
      }
      if (mode === 0) bauble(start + 96, 84, 1, colors[j % 3]);
      if (mode === 2)
        at(start + 96, 86, 1, 0.22 * sin(t + j), () => {
          line(0, 0, 0, 20, "#cb9135", 1);
          path(
            "M0 8L4 19L16 20L6 27L10 39L0 32L-10 39L-6 27L-16 20L-4 19Z",
            "#dca638",
          );
          star(0, 24, 1.1);
        });
      if (mode === 1)
        at(start + 96, 84, 0.8, 0.14 * sin(1.8 * t + j), () => {
          line(0, 0, 0, 15, "#985a18", 2);
          path("M0 10L21 29L12 45H-12L-21 29Z", colors[j % 2]);
          path("M0 10L10 29L5 45H-5L-10 29Z", "#ffce43");
          line(-20, 29, 20, 29, "#ffc85d", 2);
          glow(0, 32, 27, "#ffca44", 0.75);
          for (let z = -3; z <= 3; z++)
            line(
              z * 4,
              45,
              z * 4 + 3 * sin(t * 3 + z),
              65 - 3 * Math.abs(z),
              "#cf5616",
              2,
            );
        });
      if (mode === 3)
        for (let h = -1; h <= 1; h++) {
          for (let z = 0; z < 6 - Math.abs(h) * 2; z++)
            flower(
              start + 96 + h * 16 + 2 * sin(2 * t + j),
              82 + z * 7,
              0.7,
              z % 2 ? "#fff6bb" : "#fb5414",
            );
        }
    }
  }
  function grand() {
    const colors = ["#123970", "#cf8d1b", "#398eaa"];
    if (mode === 0) {
      path("M210 892 Q425 865 691 891 T1120 885 T1736 879V906H210Z", "#ffffff");
      for (let i = 0; i < 32; i++) {
        let x = 429 + i * 33,
          s = 0.28 + 0.45 * (1 + sin(i * 76)) * 0.5;
        at(x, 892 + 6 * sin(i), s, 0, () => {
          for (let j = 0; j < 3; j++) {
            let h = 65 - j * 15,
              w = 13 + 5 * j;
            path(
              "M0 " + -h + "l" + w + " 31h-" + 2 * w + "Z",
              j % 2 ? "#639a99" : "#386f72",
            );
            path("M0 " + -h + "l10 19l-10 -5l-10 5Z", "#fff");
          }
        });
      }
      at(452, 854, 0.93, 0, () => {
        for (let h of [-1, 1])
          line(h * 16, 0, h * 37, -17 + 6 * sin(t * 2), "#785334", 3);
        dot(0, 6, 25, "#b5d8e9");
        dot(-2, 4, 24, "white");
        dot(0, -28, 18, "#bbd9ed");
        dot(-1, -29, 17, "white");
        for (let i of [-1, 1]) dot(i * 6, -32, 2, "#122539");
        path("M1 -28L21 -24L0 -23Z", "#ff8522");
        line(-17, -11, 17, -11, "#b7192e", 8);
        line(10, -9, 18, 9, "#b7192e", 7);
        c.fillStyle = "#162f47";
        c.fillRect(-13, -61, 26, 19);
        line(-21, -43, 21, -43, "#162f47", 5);
        line(-12, -50, 12, -50, "#b7192e", 5);
        for (let z = 0; z < 3; z++) dot(0, z * 9, 2, "#234");
      });
    }
    if (mode === 1) {
      for (let i = 0; i < 11; i++)
        at(475 + 99 * i, 862 + 12 * cos(i * pi), i % 2 ? 0.78 : 1, 0, () => {
          oval(0, 12, 39, 5, 0, "#eec590");
          path("M-29 -4Q0 36 29 -4Z", "#b03619");
          oval(0, -4, 29, 6, 0, "#fba628");
          oval(0, -4, 24, 4, 0, "#8d2411");
          for (let j = -3; j <= 3; j++)
            dot(6 * j, 6 - j * j * 0.5, 1.5, "#ffcf48");
          glow(0, -16, 45, "#ff9814", 0.64 + 0.2 * sin(6 * t + i));
          at(0, -6, 1, 0.13 * sin(t * 7 + i), () => {
            path("M0 0Q-14 -7 2 -31Q14 -6 0 0", "#fb8011");
            path("M0 0Q-8 -8 1 -22Q9 -7 0 0", "#fffdd5");
          });
        });
      for (let i = 0; i < 2; i++)
        for (let k = 0; k < 54; k++) {
          let p = (k * 0.617 + t / 1.7) % 1;
          let x = (i ? 1504 : 424) + sin(k * 8) * p * 63,
            y = 833 - (90 + ((k * 73) % 132)) * 4 * p * (1 - p);
          c.globalAlpha = 1 - p;
          line(x, y, x - 1, y + 6, "#ff9a15", 1.6);
          if (k % 6 === 0) star(x, y, 0.7);
        }
      c.globalAlpha = 1;
    }
    if (mode === 2) {
      for (let h of [0, 1])
        for (let j = 0; j < 3; j++) {
          let x = (h ? 1650 : 330) + 55 * (j - 1) + 8 * sin(t + j),
            y = 668 + (j % 2) * 37 + 11 * sin(t * 1.3 + j);
          at(x, y, 1, 0.08 * cos(t + j), () => {
            c.beginPath();
            c.moveTo(0, 35);
            c.bezierCurveTo(-15, 70, 18, 88, 0, 130);
            c.strokeStyle = "#c69c57";
            c.lineWidth = 1;
            c.stroke();
            oval(0, 0, 26, 34, 0, colors[j]);
            glow(-9, -13, 23, "#ffffff", 0.57);
            oval(-12, -15, 3, 9, 0.48, "#ffffffa8");
            path("M0 32L-4 40H4Z", colors[j]);
            star(4, 4, 0.9);
          });
        }
      for (let i = 0; i < 66; i++) {
        let x = 450 + ((i * 79) % 905),
          y = 888 - ((i * 61) % 85) + 6 * sin(i + t);
        at(x, y, 0.6, 0.8 * t + i, () => {
          c.fillStyle = colors[i % 3];
          c.fillRect(-3, -6, 6, 12);
        });
      }
      for (let i = 0; i < 14; i++)
        star(1470 + i * 16, 836 - 8 * cos(i), 0.7 + 0.6 * sin(i + 3 * t));
    }
    if (mode === 3) {
      for (let i = 0; i < 78; i++) {
        let x = 422 + i * 14,
          y = 891 + 4 * sin(i / 4);
        oval(x, y, 12, 4, 0.6, "#578028");
        flower(x, y, 0.97, i % 4 ? "#f66e15" : "#b91834");
      }
      for (let h of [0, 1])
        at(h ? 1450 : 494, 812, 0.82, 0.035 * sin(2 * t + h), () => {
          line(0, 0, 0, -105, "#9f6617", 5);
          oval(0, 0, 16, 4, 0, "#ac7218");
          flower(0, -5, 1.2, "#db4610");
          dot(0, -116, 6, "#ecac22");
          path("M-66 -74Q0 -148 66 -74Z", h ? "#006853" : "#b71839");
          for (let k = -3; k <= 3; k++) {
            let x = k * 21;
            line(0, -111, x, -74, "#ffcf48", 1.4);
            line(x, -74, x + 2 * sin(t * 2 + k), -53, "#c58c0f", 2);
            dot(x + 2 * sin(t * 2 + k), -52, 4, "#fcab16");
          }
          line(-66, -74, 66, -74, "#f5bf38", 6);
          star(0, -116, 1);
        });
      for (let i = 0; i < 22; i++) {
        let p = (i * 0.618 + t / 16) % 1;
        at(280 + i * 64 + 31 * cos(t + i), 420 + p * 465, 0.7, t + i, () => {
          c.globalAlpha = sin(pi * p);
          flower(0, 0, 0.9, i % 2 ? "#f86c12" : "#cf2953");
        });
      }
    }
  }
  function onam() {
    const p = ((t + 11) % 25) / 25;
    glow(1615, 795, 35 + 4 * sin(9 * t), "#ffac22", 0.7);
    c.globalAlpha = Math.min(1, p * 12, (1 - p) * 12);
    at(430 + 855 * p, 795 + 2 * sin(4 * t), 0.94, 0, () => {
      for (let i = 0; i < 13; i++)
        line(
          i * 17,
          81 + 3 * sin(i),
          i * 17 + 13 + 5 * cos(t * 4 + i),
          81 + 3 * sin(i),
          "#62bdbb",
          2,
        );
      line(76, 59, 76, 12, "#97621f", 2);
      path("M52 28Q76 1 100 28Z", "#bd1b25");
      line(52, 28, 100, 28, "#ffc53f", 3);
      for (let i = 0; i < 10; i++)
        at(48 + i * 15.6, 59, 1, 0.2 + 0.31 * sin(4 * t - i * 0.04), () => {
          path("M-6 2L-4 -14Q0 -20 4 -14L6 2Z", "#fff9db");
          dot(0, -20, 5, "#743f25");
          line(-5, -22, 5, -22, "white", 2);
          line(1, -13, 10, -7, "#97542b", 3);
        });
      path(
        "M4 4 Q29 6 39 43 Q47 61 110 60 Q197 62 222 49 Q206 75 172 75 L66 75 Q20 74 16 28 Q15 11 4 4",
        "#542910",
      );
      for (let i = 0; i < 10; i++) {
        let a = sin(t * 4 - i * 0.04),
          x = 58 + i * 15.6 + 4 * a;
        line(x, 52, x - 6 + 13 * a, 82, "#99501e", 3);
        dot(x - 10, 65, 1.8, "#ffbc35");
      }
    });
    c.globalAlpha = 1;
  }
  const sheet = new Image();
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let last = 0,
    frame = 0,
    disposed = false;
  function render() {
    const w = canvas.width,
      h = canvas.height;
    if (!w || !h || disposed) return;
    c.clearRect(0, 0, w, h);
    c.save();
    c.lineCap = "round";
    if (header) {
      c.scale(w / 768, h / 90);
      c.translate(-655, -54);
      garland();
    } else {
      // Preserve the corner artwork's proportions on both wide screens and phones.
      const sy = Math.min(w / 940, h / (mode === 2 ? 320 : 267)),
        sx = w / 1528;
      aspect = Math.min(1, sy / sx);
      c.scale(sx, sy);
      c.translate(-208, h / sy - 906);
      if (sheet.naturalWidth) {
        const top = [0, 260, 505, 755][mode],
          bottom = [258, 502, 753, 1024][mode];
        for (const side of [0, 1]) {
          const center = side
            ? [1608, 1619, 1580, 1619][mode]
            : [296, 318, 303, 320][mode];
          const height = [156, 111, 110, 131][mode];
          const width = Math.min(
            364,
            (((height * 768) / (bottom - top)) * sy) / sx,
          );
          c.drawImage(
            sheet,
            side * 768,
            top,
            768,
            bottom - top,
            center - width / 2,
            882 - height,
            width,
            height,
          );
        }
      }
      [winter, diwali, newyear, onam][mode]();
      grand();
    }
    c.restore();
  }
  function resize() {
    const scale = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(canvas.clientWidth * scale);
    canvas.height = Math.round(canvas.clientHeight * scale);
    render();
  }
  function tick(now) {
    if (now - last >= 50) {
      t += Math.min(0.1, (now - last) / 1000);
      last = now;
      render();
    }
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    if (!paused && !document.hidden && !motion.matches && !disposed)
      frame = requestAnimationFrame(tick);
    else render();
  }
  if (!header) {
    sheet.onload = render;
    sheet.src = "/seasonal-corners.png";
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("festival-motion", onPause);
  motion.addEventListener("change", sync);
  resize();
  sync();
  return () => {
    disposed = true;
    sheet.onload = null;
    observer.disconnect();
    cancelAnimationFrame(frame);
    document.removeEventListener("visibilitychange", sync);
    window.removeEventListener("festival-motion", onPause);
    motion.removeEventListener("change", sync);
  };
}
