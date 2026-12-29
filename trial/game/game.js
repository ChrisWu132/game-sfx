// Corner Repair Shop. A small game: customers bring broken things, you fix them before the clock runs out.
const g = document.getElementById("c").getContext("2d"), hud = document.getElementById("hud");
let coins = 0, day = 1, step = 0, left = 60, raining = false;

// TODO: no sounds yet. Every moment that needs one already calls this with its name.
function sound(name) {}

const REPAIR = ["pick up item", "tape peel", "wrench ratchet", "drill", "hammer hit", "vacuum cleaner", "velcro strap", "drop item"];

function customerArrives() { sound("shop door bell"); sound("footstep"); step = 0; draw(); }
function customerLeaves() { sound("door close"); setTimeout(customerArrives, 1200); }
function repairStep() {
  sound(REPAIR[step]);
  if (++step === REPAIR.length) paid();
  draw();
}
function paid() {
  coins += 10; sound("cash register"); sound("receipt printer"); sound("coin");
  if (coins % 50 === 0) nextDay(); else customerLeaves();
}
function nextDay() { sound("broom sweep"); sound("level complete"); day++; left = 60; raining = day % 2 === 0; if (raining) sound("radio tuning"); customerLeaves(); }
function tick() { if (--left <= 10) sound("clock tick"); if (left <= 0) { sound("game over"); coins = 0; day = 1; left = 60; } draw(); }
function draw() {
  g.clearRect(0, 0, 640, 360); g.fillStyle = "#c9a26b"; g.fillRect(120, 200, 400, 40);
  g.fillStyle = "#8fd3ff"; g.fillRect(280, 160 - step * 4, 80, 40);
  hud.textContent = `Day ${day}  Coins ${coins}  Time ${left}`;
}
document.getElementById("c").onclick = repairStep;
document.addEventListener("keydown", (e) => { if (e.key === "Escape") sound("menu click"); });
setInterval(tick, 1000); customerArrives();
