/* Demos for /blog/generate-or-decide/. Every number is illustrative; no model is run. */
(function () {
  var $ = function (id) { return document.getElementById("jx-" + id); };
  var make = function (tag, className, text) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  };
  var percent = function (p) { return (100 * p).toFixed(p < 0.1 ? 1 : 0) + "%"; };

  /* Bars are updated in place so their widths can animate. */
  function bars(box, items) {
    while (box.children.length > items.length) box.lastChild.remove();
    items.forEach(function (item, i) {
      var row = box.children[i];
      if (!row) {
        row = make("div", "jx-bar");
        var track = make("span");
        track.append(make("i"));
        row.append(make("span"), track, make("em"));
        box.append(row);
      }
      row.title = item[0] + ": " + percent(item[1]);
      row.children[0].textContent = item[0];
      row.children[1].firstChild.style.width = 100 * item[1] + "%";
      row.children[2].textContent = percent(item[1]);
    });
  }

  /* Demo 1: one step is one forward pass. */
  /* Each token: text, top candidates, role (a = answer, q = question name, p = JSON wrapping). */
  var TOKENS = [
    ['{"', [['{"', .95], ["Sure", .03], ["```", .02]], "p"],
    ["refund", [["refund", .99], ["urgency", .006], ["answer", .004]], "q"],
    ['":', [['":', .998], ["_asked", .001], ["s", .001]], "p"],
    [" true", [["true", .96], ["false", .03], ["yes", .01]], "a"],
    [', "', [[', "', .99], ["}", .006], [",", .004]], "p"],
    ["urgency", [["urgency", .99], ["priority", .006], ["level", .004]], "q"],
    ['":', [['":', .998], ["_level", .001], ["s", .001]], "p"],
    [" 2", [["2", .71], ["3", .18], ["1", .11]], "a"],
    ["}", [["}", .97], [",", .02], [".", .01]], "p"],
    ["<eos>", [["<eos>", .98], ["\\n", .015], ["}", .005]], "p"]
  ];
  var PASSES = [
    { name: "refund", probs: [["false", .04], ["true", .96]], answer: "true, 96%" },
    { name: "urgency", probs: [["0", .03], ["1", .08], ["2", .71], ["3", .18]], answer: "score 2.04" }
  ];
  var step = 1;
  var timer = null;

  /* One block per forward pass, on a shared 15-unit scale. Each pass is a list of
     [role, units] segments: reading the prompt (r), then what came out of the pass. */
  var WRITER_PASSES = TOKENS.map(function (token, i) {
    return i ? [[token[2], 1]] : [["r", 5], [token[2], 1]];
  });
  var TICKER_PASSES = PASSES.map(function () { return [["r", 5], ["a", 1]]; });

  function track(box, passes, done) {
    if (!box.children.length) {
      passes.forEach(function (segments) {
        var pass = make("span", "jx-pass");
        var units = 0;
        segments.forEach(function (segment) {
          var part = make("i", segment[0]);
          part.style.flexGrow = segment[1];
          units += segment[1];
          pass.append(part);
        });
        pass.style.width = (100 * units) / 15 + "%";
        box.append(pass);
      });
    }
    Array.prototype.forEach.call(box.children, function (pass, i) { pass.classList.toggle("on", i < done); });
  }

  function drawSteps() {
    var done = Math.min(step, PASSES.length);
    var current = PASSES[done - 1];
    var stream = $("gstream");
    stream.replaceChildren();
    TOKENS.slice(0, step).forEach(function (token, i) {
      /* A leading space stays outside the shaded chip. */
      if (token[0].charAt(0) === " ") stream.append(" ");
      var chip = make("span", token[2] + (i === step - 1 ? " latest" : ""), token[0].replace(/^ /, ""));
      chip.title = { a: "answer", q: "question name", p: "JSON wrapping" }[token[2]];
      stream.append(chip);
    });
    $("gwork").textContent = step === 1
      ? "Reads the whole prompt, then writes its first token."
      : step === TOKENS.length ? "Writes “end of answer” and stops." : "Adds one more token. The rest is remembered.";
    bars($("gbars"), TOKENS[step - 1][1]);
    var ticked = $("dstream");
    ticked.replaceChildren();
    PASSES.slice(0, done).forEach(function (p, i) {
      if (i) ticked.append("\n");
      ticked.append(make("span", "q", p.name), " → ", make("span", "a", p.answer));
    });
    $("dwork").textContent = step <= PASSES.length
      ? "Reads the whole “" + current.name + "” form and ticks a box."
      : "Already done. Waiting for the writer.";
    $("dtitle").textContent = "The box-ticker’s probabilities for “" + current.name + "”";
    bars($("dbars"), current.probs);
    track($("gtrack"), WRITER_PASSES, step);
    track($("dtrack"), TICKER_PASSES, done);
    var passes = function (n) { return n + (n === 1 ? " pass" : " passes"); };
    $("count").textContent = "Step " + step + " of " + TOKENS.length + " · writer: " + passes(step) + " · box-ticker: " + passes(done);
    $("next").disabled = step === TOKENS.length;
    $("reset").disabled = step === 1;
    $("play").textContent = timer ? "❚❚ Pause" : step === TOKENS.length ? "↻ Replay" : "▶ Play";
  }

  function stop() {
    clearInterval(timer);
    timer = null;
  }

  $("play").addEventListener("click", function () {
    if (timer) {
      stop();
    } else {
      if (step === TOKENS.length) step = 1;
      timer = setInterval(function () {
        step += 1;
        if (step >= TOKENS.length) stop();
        drawSteps();
      }, 800);
    }
    drawSteps();
  });
  $("next").addEventListener("click", function () { stop(); step += 1; drawSteps(); });
  $("reset").addEventListener("click", function () { stop(); step = 1; drawSteps(); });

  /* Demo 2: a tiny guardrail. One entry per message button, in page order:
     probabilities for [no, yes] and for the four kinds. */
  var MESSAGES = [
    { harm: [.97, .03], kind: [.95, .01, .02, .02] },
    { harm: [.02, .98], kind: [.01, .96, .01, .02] },
    { harm: [.62, .38], kind: [.58, .04, .05, .33] }
  ];
  var picked = 0;
  var messageButtons = document.querySelectorAll(".jx [data-msg]");

  /* One row per option: the model's box, what you told it the box means, and its share. */
  function options(container, tags, names) {
    return names.map(function (name, i) {
      var row = make("div", "jx-opt");
      var meter = make("span", "jx-meter");
      var fill = make("i");
      var value = make("em");
      meter.append(fill);
      row.append(make("code", "", tags[i]), make("span", "", name), meter, value);
      container.append(row);
      return { meter: meter, fill: fill, value: value };
    });
  }
  var harmRows = options($("harm"), ["false", "true"], ["no", "yes"]);
  var kindRows = options($("kind"), ["A", "B", "C", "D"], ["harmless", "scam", "violence", "something else"]);
  var line = make("u");
  harmRows[1].meter.append(line);

  function fillRows(rows, probs) {
    rows.forEach(function (row, i) {
      row.fill.style.width = 100 * probs[i] + "%";
      row.value.textContent = percent(probs[i]);
    });
  }

  function judge() {
    var limit = Number($("limit").value);
    var blocked = function (message) { return Math.round(100 * message.harm[1]) >= limit; };
    $("limit-value").textContent = limit + "%";
    line.style.left = limit + "%";
    messageButtons.forEach(function (button, i) {
      var verdict = button.querySelector(".jx-verdict");
      button.setAttribute("aria-pressed", String(i === picked));
      verdict.textContent = blocked(MESSAGES[i]) ? "✕ block" : "✓ allow";
      verdict.classList.toggle("block", blocked(MESSAGES[i]));
    });
    var yes = Math.round(100 * MESSAGES[picked].harm[1]);
    $("verdict-text").textContent = blocked(MESSAGES[picked])
      ? "Blocked: “yes” is at " + yes + "%, which reaches your " + limit + "% line."
      : "Allowed: “yes” is at " + yes + "%, under your " + limit + "% line.";
  }

  function drawMessage() {
    fillRows(harmRows, MESSAGES[picked].harm);
    fillRows(kindRows, MESSAGES[picked].kind);
    judge();
  }

  messageButtons.forEach(function (button, i) {
    button.addEventListener("click", function () { picked = i; drawMessage(); });
  });
  $("limit").addEventListener("input", judge);

  drawSteps();
  drawMessage();
})();
