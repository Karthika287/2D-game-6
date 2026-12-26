(() => {
  "use strict";

  // =========================================================================
  // Canvas Setup & Core Constants
  // =========================================================================
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const WIDTH = canvas.width; // 1000
  const HEIGHT = canvas.height; // 600
  const TWO_PI = Math.PI * 2;

  // Level 1 Constants
  const LEVEL_TITLE = "Chromatic Jungle \u2013 Star Calibration";
  const LEVEL_DURATION = 90; // seconds
  const TOTAL_TARGETS = 5;
  const BASE_TARGET_POINTS = 200;
  const MAX_SPEED_BONUS = 150;
  const SPEED_BONUS_WINDOW = 18;
  const SUCCESS_TRANSITION_DURATION = 0.85;

  // Level 2 Constants
  const LEVEL2_TITLE = "Predator's Dawn \u2013 Celestial Finale";
  const LEVEL2_DURATION = 100; // seconds
  const LEVEL2_NODE_POINTS = 300;
  const LEVEL2_COMPLETION_BONUS = 500;

  // Level 1 central astrolabe geometry
  const ASTROLABE = {
    x: WIDTH * 0.5,
    y: 332,
    coreRadius: 34,
    targetOrbitRadius: 224,
    rotationSpeed: 2.25,
    angleTolerance: 0.19,
  };

  // Distinct chromatic pigments cycled with SPACE
  const PIGMENTS = [
    {
      name: "Emerald",
      hex: "#2ef2a2",
      glow: "rgba(46, 242, 162, 0.75)",
      soft: "rgba(46, 242, 162, 0.22)",
    },
    {
      name: "Celestial Cyan",
      hex: "#2ce6ff",
      glow: "rgba(44, 230, 255, 0.75)",
      soft: "rgba(44, 230, 255, 0.22)",
    },
    {
      name: "Solar Amber",
      hex: "#ffd166",
      glow: "rgba(255, 209, 102, 0.78)",
      soft: "rgba(255, 209, 102, 0.24)",
    },
    {
      name: "Orchid Violet",
      hex: "#c77dff",
      glow: "rgba(199, 125, 255, 0.76)",
      soft: "rgba(199, 125, 255, 0.22)",
    },
  ];

  const INITIAL_RING_ANGLES = [0.75, -2.1, 2.35];
  const INITIAL_RING_COLORS = [0, 2, 3];

  // =========================================================================
  // Shared & Level 1 Game State
  // =========================================================================
  const state = {
    phase: "intro", // "intro" | "playing" | "won" | "lost" | "level2"
    level1Completed: false,
    time: 0,
    timeRemaining: LEVEL_DURATION,
    score: 0,
    totalSpeedBonus: 0,
    selectedRingIndex: 0, // 0 = Inner (A), 1 = Middle (S), 2 = Outer (D)
    currentTargetIndex: 0,
    targetElapsed: 0,
    isTransitioning: false,
    transitionTimer: 0,
    alignmentPulse: 0,
    lastAccuracy: 0,
    hoveredButtonId: null,
    targets: [],
    floatingPopups: [],
    burstWaves: [],

    // Level 1 three concentric rotating astrolabe rings
    rings: [
      {
        id: "inner",
        label: "Inner",
        keyHint: "A",
        radius: 72,
        hitMin: 38,
        hitMax: 97,
        bandWidth: 19,
        angle: INITIAL_RING_ANGLES[0],
        colorIndex: INITIAL_RING_COLORS[0],
        angleAligned: false,
        colorAligned: false,
        aligned: false,
        alignGlow: 0,
      },
      {
        id: "middle",
        label: "Middle",
        keyHint: "S",
        radius: 122,
        hitMin: 97,
        hitMax: 148,
        bandWidth: 21,
        angle: INITIAL_RING_ANGLES[1],
        colorIndex: INITIAL_RING_COLORS[1],
        angleAligned: false,
        colorAligned: false,
        aligned: false,
        alignGlow: 0,
      },
      {
        id: "outer",
        label: "Outer",
        keyHint: "D",
        radius: 174,
        hitMin: 148,
        hitMax: 204,
        bandWidth: 22,
        angle: INITIAL_RING_ANGLES[2],
        colorIndex: INITIAL_RING_COLORS[2],
        angleAligned: false,
        colorAligned: false,
        aligned: false,
        alignGlow: 0,
      },
    ],

    // Level 2 state: interconnected nodes, crystal beam & camouflage predators
    level2: {
      timeRemaining: LEVEL2_DURATION,
      score: 0,
      completionBonusAwarded: false,
      loseReason: "", // "time" | "crystal"
      selectedNodeIndex: 0, // 0 = Left (A), 1 = Center (S), 2 = Right (D)
      nodes: [],
      beam: {
        x: WIDTH * 0.5,
        y: 478,
        halfLength: 196,
        tilt: 0, // radians (-0.34 .. +0.34)
        targetTilt: 0,
        crystalPos: 0, // normalized along beam (-1 .. +1)
        crystalVel: 0,
        dangerLevel: 0, // 0 = safe, 1 = amber, 2 = critical edge risk
        edgeShake: 0,
        predatorTiltImpulse: 0,
      },
      predators: [],
      disturbanceFlash: 0,
      collisionCount: 0,
      lastEncounterText: "",
    },
  };

  let uiButtons = [];

  const keys = {
    ArrowLeft: false,
    ArrowRight: false,
  };

  // =========================================================================
  // Procedural Ambient Jungle & Celestial Assets
  // =========================================================================
  const stars = Array.from({ length: 85 }, (_, i) => ({
    x: ((i * 197 + 43) % 980) + 10,
    y: ((i * 131 + 29) % 560) + 20,
    radius: (i % 3) * 0.65 + 0.7,
    phase: i * 0.7,
    speed: 1.1 + (i % 5) * 0.35,
  }));

  const spores = Array.from({ length: 34 }, (_, i) => ({
    x: (i * 97) % WIDTH,
    y: (i * 73) % HEIGHT,
    radius: 1.6 + (i % 4) * 0.85,
    vx: (i % 2 === 0 ? 1 : -1) * (8 + (i % 5) * 3),
    vy: -(7 + (i % 4) * 4),
    phase: i * 0.9,
    colorIndex: i % PIGMENTS.length,
  }));

  const foliageClusters = [
    // Left canopy
    { x: 40, y: 155, scale: 1.1, baseAngle: 0.42, color: "#0b3b34", vein: "#2ef2a2", phase: 0.2 },
    { x: 18, y: 278, scale: 1.25, baseAngle: 0.18, color: "#0d4940", vein: "#2ce6ff", phase: 1.1 },
    { x: 50, y: 410, scale: 1.08, baseAngle: -0.15, color: "#0a332d", vein: "#2ef2a2", phase: 2.0 },
    { x: 24, y: 530, scale: 1.3, baseAngle: -0.5, color: "#12423d", vein: "#c77dff", phase: 2.9 },
    { x: 132, y: 560, scale: 0.9, baseAngle: -0.85, color: "#0f3f38", vein: "#ffd166", phase: 0.8 },
    // Right canopy
    { x: 960, y: 160, scale: 1.1, baseAngle: Math.PI - 0.42, color: "#0b3b34", vein: "#c77dff", phase: 0.6 },
    { x: 982, y: 282, scale: 1.25, baseAngle: Math.PI - 0.18, color: "#0d4940", vein: "#2ef2a2", phase: 1.5 },
    { x: 950, y: 412, scale: 1.08, baseAngle: Math.PI + 0.15, color: "#0a332d", vein: "#2ce6ff", phase: 2.4 },
    { x: 976, y: 532, scale: 1.3, baseAngle: Math.PI + 0.5, color: "#12423d", vein: "#ffd166", phase: 3.1 },
    { x: 868, y: 562, scale: 0.9, baseAngle: Math.PI + 0.85, color: "#0f3f38", vein: "#2ef2a2", phase: 1.2 },
  ];

  // Extra dense Level 2 canopy foliage & vines
  const level2ExtraFoliage = [
    { x: 112, y: 102, scale: 0.85, baseAngle: 0.68, color: "#0e3e37", vein: "#c77dff", phase: 0.5 },
    { x: 888, y: 106, scale: 0.85, baseAngle: Math.PI - 0.68, color: "#0e3e37", vein: "#2ce6ff", phase: 1.7 },
    { x: 64, y: 488, scale: 1.05, baseAngle: -0.35, color: "#153042", vein: "#ffd166", phase: 2.2 },
    { x: 936, y: 488, scale: 1.05, baseAngle: Math.PI + 0.35, color: "#153042", vein: "#2ef2a2", phase: 0.9 },
    { x: 245, y: 582, scale: 0.9, baseAngle: -1.1, color: "#0c3a32", vein: "#2ce6ff", phase: 1.4 },
    { x: 755, y: 582, scale: 0.9, baseAngle: Math.PI + 1.1, color: "#0c3a32", vein: "#c77dff", phase: 2.7 },
  ];

  const vines = [
    { startX: 88, startY: -10, length: 225, curve: 32, colorIndex: 0, phase: 0.3 },
    { startX: 168, startY: -10, length: 145, curve: -22, colorIndex: 1, phase: 1.4 },
    { startX: 836, startY: -10, length: 150, curve: 24, colorIndex: 3, phase: 2.1 },
    { startX: 912, startY: -10, length: 235, curve: -34, colorIndex: 2, phase: 0.9 },
  ];

  const level2ExtraVines = [
    { startX: 342, startY: -10, length: 118, curve: 20, colorIndex: 2, phase: 0.7 },
    { startX: 658, startY: -10, length: 118, curve: -20, colorIndex: 0, phase: 1.8 },
    { startX: 46, startY: 220, length: 205, curve: 28, colorIndex: 3, phase: 2.4 },
    { startX: 954, startY: 220, length: 205, curve: -28, colorIndex: 1, phase: 1.1 },
  ];

  const level2Waypoints = [
    { x: 358, y: 118, radius: 5, colorIndex: 1, phase: 0.4 },
    { x: 642, y: 118, radius: 5, colorIndex: 3, phase: 1.9 },
    { x: 355, y: 342, radius: 4.5, colorIndex: 0, phase: 1.1 },
    { x: 645, y: 342, radius: 4.5, colorIndex: 2, phase: 2.6 },
  ];

  // Hidden vine spots where Level 2 camouflage predator eyes appear
  const PREDATOR_VINE_SPOTS = [
    { x: 76, y: 185 },
    { x: 924, y: 185 },
    { x: 68, y: 365 },
    { x: 932, y: 365 },
    { x: 130, y: 515 },
    { x: 870, y: 515 },
    { x: 348, y: 112 },
    { x: 652, y: 112 },
  ];

  // =========================================================================
  // Level 1 Target Generation & Reset
  // =========================================================================
  function generateTargets() {
    const ringOrder = [0, 1, 2, 1, 2];
    if (Math.random() > 0.5) {
      ringOrder[3] = 0;
      ringOrder[4] = 2;
    }

    const targets = [];
    const presetAngles = [
      -Math.PI * 0.25,
      Math.PI * 0.18,
      Math.PI * 0.78,
      -Math.PI * 0.72,
      -Math.PI * 0.12,
    ];

    let previousAngle = INITIAL_RING_ANGLES[0];
    let previousColor = INITIAL_RING_COLORS[0];

    for (let i = 0; i < TOTAL_TARGETS; i++) {
      const ringIndex = ringOrder[i];
      let angle = normalizeAngle(presetAngles[i] + (Math.random() - 0.5) * 0.45);
      if (
        Math.abs(shortestAngleDiff(angle, previousAngle)) < 0.75 ||
        Math.abs(shortestAngleDiff(angle, INITIAL_RING_ANGLES[ringIndex])) < 0.75
      ) {
        angle = normalizeAngle(angle + 1.35);
      }

      let colorIndex = Math.floor(Math.random() * PIGMENTS.length);
      if (colorIndex === previousColor || colorIndex === INITIAL_RING_COLORS[ringIndex]) {
        colorIndex = (colorIndex + 1) % PIGMENTS.length;
        if (colorIndex === previousColor || colorIndex === INITIAL_RING_COLORS[ringIndex]) {
          colorIndex = (colorIndex + 1) % PIGMENTS.length;
        }
      }

      targets.push({
        ringIndex,
        angle,
        colorIndex,
        completed: false,
      });

      previousAngle = angle;
      previousColor = colorIndex;
    }

    return targets;
  }

  function resetLevel1State() {
    state.timeRemaining = LEVEL_DURATION;
    state.score = 0;
    state.totalSpeedBonus = 0;
    state.selectedRingIndex = 0;
    state.currentTargetIndex = 0;
    state.targetElapsed = 0;
    state.isTransitioning = false;
    state.transitionTimer = 0;
    state.alignmentPulse = 0;
    state.lastAccuracy = 0;
    state.floatingPopups = [];
    state.burstWaves = [];

    state.rings.forEach((ring, idx) => {
      ring.angle = INITIAL_RING_ANGLES[idx];
      ring.colorIndex = INITIAL_RING_COLORS[idx];
      ring.angleAligned = false;
      ring.colorAligned = false;
      ring.aligned = false;
      ring.alignGlow = 0;
    });

    state.targets = generateTargets();
    keys.ArrowLeft = false;
    keys.ArrowRight = false;
  }

  function startLevel1() {
    resetLevel1State();
    state.phase = "playing";
  }

  // =========================================================================
  // Level 2 Initialization & Reset
  // =========================================================================
  function createLevel2Nodes() {
    return [
      {
        id: "left-node",
        label: "Left Node",
        keyHint: "A",
        x: 215,
        y: 238,
        innerRadius: 42,
        outerRadius: 68,
        orbitRadius: 94,
        hitRadius: 84,
        angle: -0.95,
        innerAngle: 0.95,
        colorIndex: 0,
        targetAngle: -Math.PI * 0.65,
        targetColorIndex: 1,
        angleAligned: false,
        colorAligned: false,
        aligned: false,
        scored: false,
        stability: 0.5,
        disturbanceTimer: 0,
        shakeOffset: 0,
      },
      {
        id: "center-node",
        label: "Center Node",
        keyHint: "S",
        x: 500,
        y: 184,
        innerRadius: 42,
        outerRadius: 68,
        orbitRadius: 94,
        hitRadius: 84,
        angle: 1.35,
        innerAngle: -1.35,
        colorIndex: 2,
        targetAngle: -Math.PI * 0.5,
        targetColorIndex: 2,
        angleAligned: false,
        colorAligned: false,
        aligned: false,
        scored: false,
        stability: 0.6,
        disturbanceTimer: 0,
        shakeOffset: 0,
      },
      {
        id: "right-node",
        label: "Right Node",
        keyHint: "D",
        x: 785,
        y: 238,
        innerRadius: 42,
        outerRadius: 68,
        orbitRadius: 94,
        hitRadius: 84,
        angle: 2.35,
        innerAngle: -2.35,
        colorIndex: 3,
        targetAngle: -Math.PI * 0.35,
        targetColorIndex: 0,
        angleAligned: false,
        colorAligned: false,
        aligned: false,
        scored: false,
        stability: 0.5,
        disturbanceTimer: 0,
        shakeOffset: 0,
      },
    ];
  }

  function createLevel2Predators() {
    // 3 camouflaged predators cycling across hidden vine spots
    return [
      {
        id: 0,
        spotIndex: 0,
        x: PREDATOR_VINE_SPOTS[0].x,
        y: PREDATOR_VINE_SPOTS[0].y,
        state: "hidden", // "hidden" | "warning" | "active"
        timer: 2.2,
        duration: 2.2,
        blinkPhase: 0.3,
        targetNodeIndex: 0,
        struck: false,
      },
      {
        id: 1,
        spotIndex: 3,
        x: PREDATOR_VINE_SPOTS[3].x,
        y: PREDATOR_VINE_SPOTS[3].y,
        state: "hidden",
        timer: 4.8,
        duration: 4.8,
        blinkPhase: 1.7,
        targetNodeIndex: 2,
        struck: false,
      },
      {
        id: 2,
        spotIndex: 6,
        x: PREDATOR_VINE_SPOTS[6].x,
        y: PREDATOR_VINE_SPOTS[6].y,
        state: "hidden",
        timer: 7.4,
        duration: 7.4,
        blinkPhase: 2.5,
        targetNodeIndex: 1,
        struck: false,
      },
    ];
  }

  function resetLevel2State() {
    const l2 = state.level2;
    l2.timeRemaining = LEVEL2_DURATION;
    l2.score = 0;
    l2.completionBonusAwarded = false;
    l2.loseReason = "";
    l2.selectedNodeIndex = 0;
    l2.nodes = createLevel2Nodes();
    l2.beam.tilt = 0;
    l2.beam.targetTilt = 0;
    l2.beam.crystalPos = 0;
    l2.beam.crystalVel = 0;
    l2.beam.dangerLevel = 0;
    l2.beam.edgeShake = 0;
    l2.beam.predatorTiltImpulse = 0;
    l2.predators = createLevel2Predators();
    l2.disturbanceFlash = 0;
    l2.collisionCount = 0;
    l2.lastEncounterText = "Canopy Calm \u2013 Align all 3 nodes";

    state.floatingPopups = [];
    state.burstWaves = [];
    keys.ArrowLeft = false;
    keys.ArrowRight = false;
  }

  function enterLevel2() {
    if (!state.level1Completed) return;
    resetLevel2State();
    state.phase = "level2-intro";
  }

  function startLevel2() {
    if (!state.level1Completed) return;
    resetLevel2State();
    state.phase = "level2";
  }

  // Initialize Level 1 targets on load
  resetLevel1State();

  // =========================================================================
  // Math & Utility Helpers
  // =========================================================================
  function normalizeAngle(angle) {
    return ((angle % TWO_PI) + TWO_PI) % TWO_PI;
  }

  function shortestAngleDiff(a, b) {
    let diff = normalizeAngle(a - b);
    if (diff > Math.PI) diff -= TWO_PI;
    return diff;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function formatTime(seconds) {
    const clamped = Math.max(0, Math.ceil(seconds));
    const mins = Math.floor(clamped / 60);
    const secs = clamped % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function getCanvasCoordinates(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = WIDTH / rect.width;
    const scaleY = HEIGHT / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  }

  function findRingAtPoint(x, y) {
    const dx = x - ASTROLABE.x;
    const dy = y - ASTROLABE.y;
    const dist = Math.hypot(dx, dy);
    return state.rings.findIndex((ring) => dist >= ring.hitMin && dist <= ring.hitMax);
  }

  function findLevel2NodeAtPoint(x, y) {
    return state.level2.nodes.findIndex(
      (node) => Math.hypot(x - node.x, y - node.y) <= node.hitRadius
    );
  }

  function findButtonAtPoint(x, y) {
    return uiButtons.find(
      (btn) => x >= btn.x && x <= btn.x + btn.w && y >= btn.y && y <= btn.y + btn.h
    );
  }

  function getCurrentTarget() {
    return state.targets[state.currentTargetIndex] || null;
  }

  // =========================================================================
  // Input Handlers (Keyboard & Mouse)
  // =========================================================================
  window.addEventListener("keydown", (event) => {
    const key = event.key;
    const lower = key.toLowerCase();

    if (key === "ArrowLeft" || key === "ArrowRight" || key === " ") {
      event.preventDefault();
    }

    if (key === "Enter" && !event.repeat) {
      if (state.phase === "intro" || state.phase === "lost") {
        startLevel1();
        return;
      }
      if (state.phase === "level2-intro" || state.phase === "level2-lost") {
        startLevel2();
        return;
      }
    }

    if (state.phase === "playing") {
      if (key === "ArrowLeft") keys.ArrowLeft = true;
      if (key === "ArrowRight") keys.ArrowRight = true;

      if (lower === "a") state.selectedRingIndex = 0;
      if (lower === "s") state.selectedRingIndex = 1;
      if (lower === "d") state.selectedRingIndex = 2;

      if (key === " " && !event.repeat && !state.isTransitioning) {
        const selectedRing = state.rings[state.selectedRingIndex];
        selectedRing.colorIndex = (selectedRing.colorIndex + 1) % PIGMENTS.length;
      }
    } else if (state.phase === "level2") {
      if (key === "ArrowLeft") keys.ArrowLeft = true;
      if (key === "ArrowRight") keys.ArrowRight = true;

      // Select Left (A), Center (S), or Right (D) astrolabe node
      if (lower === "a") state.level2.selectedNodeIndex = 0;
      if (lower === "s") state.level2.selectedNodeIndex = 1;
      if (lower === "d") state.level2.selectedNodeIndex = 2;

      // Cycle selected node's pigment color on SPACE
      if (key === " " && !event.repeat) {
        const selectedNode = state.level2.nodes[state.level2.selectedNodeIndex];
        selectedNode.colorIndex = (selectedNode.colorIndex + 1) % PIGMENTS.length;
      }
    }
  });

  window.addEventListener("keyup", (event) => {
    if (event.key === "ArrowLeft") keys.ArrowLeft = false;
    if (event.key === "ArrowRight") keys.ArrowRight = false;
  });

  window.addEventListener("blur", () => {
    keys.ArrowLeft = false;
    keys.ArrowRight = false;
  });

  canvas.addEventListener("mousedown", (event) => {
    const pos = getCanvasCoordinates(event.clientX, event.clientY);

    if (state.phase === "playing") {
      const clickedRing = findRingAtPoint(pos.x, pos.y);
      if (clickedRing !== -1) {
        state.selectedRingIndex = clickedRing;
      }
      return;
    }

    if (state.phase === "level2") {
      const clickedBtn = findButtonAtPoint(pos.x, pos.y);
      if (clickedBtn) {
        clickedBtn.onClick();
        return;
      }
      const clickedNode = findLevel2NodeAtPoint(pos.x, pos.y);
      if (clickedNode !== -1) {
        state.level2.selectedNodeIndex = clickedNode;
      }
      return;
    }

    const clickedBtn = findButtonAtPoint(pos.x, pos.y);
    if (clickedBtn) {
      clickedBtn.onClick();
    }
  });

  canvas.addEventListener("mousemove", (event) => {
    const pos = getCanvasCoordinates(event.clientX, event.clientY);

    if (state.phase === "playing") {
      state.hoveredButtonId = null;
      const hoveredRing = findRingAtPoint(pos.x, pos.y);
      canvas.style.cursor = hoveredRing !== -1 ? "pointer" : "default";
      return;
    }

    if (state.phase === "level2") {
      const hoveredBtn = findButtonAtPoint(pos.x, pos.y);
      state.hoveredButtonId = hoveredBtn ? hoveredBtn.id : null;
      const hoveredNode = findLevel2NodeAtPoint(pos.x, pos.y);
      canvas.style.cursor = hoveredBtn || hoveredNode !== -1 ? "pointer" : "default";
      return;
    }

    const hoveredBtn = findButtonAtPoint(pos.x, pos.y);
    state.hoveredButtonId = hoveredBtn ? hoveredBtn.id : null;
    canvas.style.cursor = hoveredBtn ? "pointer" : "default";
  });

  // =========================================================================
  // Update Loops (Shared Ambient + Level 1 + Level 2)
  // =========================================================================
  function spawnAlignmentSuccess(target, totalAward, speedBonus) {
    const pigment = PIGMENTS[target.colorIndex];
    const tx = ASTROLABE.x + Math.cos(target.angle) * ASTROLABE.targetOrbitRadius;
    const ty = ASTROLABE.y + Math.sin(target.angle) * ASTROLABE.targetOrbitRadius;

    state.burstWaves.push({
      x: ASTROLABE.x,
      y: ASTROLABE.y,
      radius: ASTROLABE.coreRadius,
      maxRadius: 265,
      color: pigment.hex,
      life: 0,
      duration: 0.78,
    });

    state.burstWaves.push({
      x: tx,
      y: ty,
      radius: 10,
      maxRadius: 85,
      color: pigment.hex,
      life: 0,
      duration: 0.65,
    });

    state.floatingPopups.push({
      x: tx,
      y: ty - 24,
      text: `+${totalAward}`,
      subtext: speedBonus > 0 ? `+${speedBonus} Speed Bonus!` : "Aligned!",
      color: pigment.hex,
      life: 0,
      duration: 1.25,
    });
  }

  function updateAmbientEffects(dt) {
    for (const spore of spores) {
      spore.x += spore.vx * dt + Math.sin(state.time * 1.4 + spore.phase) * 6 * dt;
      spore.y += spore.vy * dt;

      if (spore.y < -12) {
        spore.y = HEIGHT + 12;
        spore.x = (spore.x + 137) % WIDTH;
      }
      if (spore.x < -12) spore.x = WIDTH + 12;
      if (spore.x > WIDTH + 12) spore.x = -12;
    }

    state.burstWaves = state.burstWaves.filter((wave) => {
      wave.life += dt;
      return wave.life < wave.duration;
    });

    state.floatingPopups = state.floatingPopups.filter((popup) => {
      popup.life += dt;
      popup.y -= 28 * dt;
      return popup.life < popup.duration;
    });
  }

  function updateLevel1(dt) {
    if (state.isTransitioning) {
      state.transitionTimer -= dt;
      state.alignmentPulse += (1 - state.alignmentPulse) * Math.min(1, dt * 8);

      if (state.transitionTimer <= 0) {
        state.isTransitioning = false;
        state.alignmentPulse = 0;
        state.targetElapsed = 0;

        if (state.currentTargetIndex + 1 >= TOTAL_TARGETS) {
          state.phase = "won";
          state.level1Completed = true;
          keys.ArrowLeft = false;
          keys.ArrowRight = false;
        } else {
          state.currentTargetIndex += 1;
        }
      }
      return;
    }

    state.timeRemaining = Math.max(0, state.timeRemaining - dt);
    state.targetElapsed += dt;

    if (state.timeRemaining <= 0) {
      state.phase = "lost";
      keys.ArrowLeft = false;
      keys.ArrowRight = false;
      return;
    }

    const activeRing = state.rings[state.selectedRingIndex];
    if (keys.ArrowLeft) {
      activeRing.angle = normalizeAngle(activeRing.angle - ASTROLABE.rotationSpeed * dt);
    }
    if (keys.ArrowRight) {
      activeRing.angle = normalizeAngle(activeRing.angle + ASTROLABE.rotationSpeed * dt);
    }

    const target = getCurrentTarget();
    if (!target) return;

    for (let i = 0; i < state.rings.length; i++) {
      const ring = state.rings[i];
      const diff = Math.abs(shortestAngleDiff(ring.angle, target.angle));
      const isTargetRing = i === target.ringIndex;

      ring.angleAligned = isTargetRing && diff <= ASTROLABE.angleTolerance;
      ring.colorAligned = isTargetRing && ring.colorIndex === target.colorIndex;
      ring.aligned = ring.angleAligned && ring.colorAligned;

      const targetGlow = ring.aligned ? 1 : 0;
      ring.alignGlow += (targetGlow - ring.alignGlow) * Math.min(1, dt * 8);
    }

    const targetRing = state.rings[target.ringIndex];
    const targetDiff = Math.abs(shortestAngleDiff(targetRing.angle, target.angle));
    const angularScore = Math.max(0, 1 - targetDiff / Math.PI);
    state.lastAccuracy = Math.round(angularScore * 100);

    if (targetRing.aligned) {
      target.completed = true;
      const speedFactor = Math.max(0, 1 - state.targetElapsed / SPEED_BONUS_WINDOW);
      const speedBonus = Math.round(MAX_SPEED_BONUS * speedFactor);
      const award = BASE_TARGET_POINTS + speedBonus;

      state.score += award;
      state.totalSpeedBonus += speedBonus;
      state.isTransitioning = true;
      state.transitionTimer = SUCCESS_TRANSITION_DURATION;
      state.alignmentPulse = 1;

      spawnAlignmentSuccess(target, award, speedBonus);
    }
  }

  function triggerPredatorEncounter(predator) {
    const l2 = state.level2;
    const disturbedNode = l2.nodes[l2.selectedNodeIndex];

    // Temporarily disturb the selected node's alignment
    const angleKick = (Math.random() > 0.5 ? 1 : -1) * (0.36 + Math.random() * 0.2);
    disturbedNode.angle = normalizeAngle(disturbedNode.angle + angleKick);
    disturbedNode.innerAngle = normalizeAngle(disturbedNode.innerAngle - angleKick);
    disturbedNode.disturbanceTimer = 1.65;

    // Disturb the beam balance toward the predator's side
    const sideDir = predator.x < WIDTH * 0.5 ? -1 : 1;
    l2.beam.predatorTiltImpulse = sideDir * 0.16;
    l2.beam.crystalVel += sideDir * 0.22;

    l2.disturbanceFlash = 1;
    l2.collisionCount += 1;
    l2.lastEncounterText = `Predator struck ${disturbedNode.label}! Re-align & balance!`;

    state.burstWaves.push({
      x: predator.x,
      y: predator.y,
      radius: 12,
      maxRadius: 95,
      color: "#ff5c7a",
      life: 0,
      duration: 0.55,
    });

    state.burstWaves.push({
      x: disturbedNode.x,
      y: disturbedNode.y,
      radius: 26,
      maxRadius: 105,
      color: "#ff5c7a",
      life: 0,
      duration: 0.6,
    });

    state.floatingPopups.push({
      x: disturbedNode.x,
      y: disturbedNode.y - 78,
      text: "DISTURBED!",
      subtext: "Re-align Node!",
      color: "#ff6b6b",
      life: 0,
      duration: 1.15,
    });
  }

  function updateLevel2Predators(dt) {
    const l2 = state.level2;
    const occupiedSpots = new Set(
      l2.predators.filter((p) => p.state !== "hidden").map((p) => p.spotIndex)
    );

    let anyActive = false;

    for (const pred of l2.predators) {
      pred.timer -= dt;

      if (pred.state === "hidden" && pred.timer <= 0) {
        // Choose a free vine hiding spot so predator eyes appear at changing positions
        const available = PREDATOR_VINE_SPOTS.map((_, idx) => idx).filter(
          (idx) => !occupiedSpots.has(idx) && idx !== pred.spotIndex
        );
        const nextSpot =
          available.length > 0
            ? available[Math.floor(Math.random() * available.length)]
            : (pred.spotIndex + 1) % PREDATOR_VINE_SPOTS.length;

        pred.spotIndex = nextSpot;
        occupiedSpots.add(nextSpot);
        pred.x = PREDATOR_VINE_SPOTS[nextSpot].x;
        pred.y = PREDATOR_VINE_SPOTS[nextSpot].y;
        pred.state = "warning";
        pred.duration = 2.25;
        pred.timer = pred.duration;
        pred.targetNodeIndex = l2.selectedNodeIndex;
        pred.struck = false;
      } else if (pred.state === "warning" && pred.timer <= 0) {
        pred.state = "active";
        pred.duration = 1.9;
        pred.timer = pred.duration;
        pred.targetNodeIndex = l2.selectedNodeIndex;
        if (!pred.struck) {
          pred.struck = true;
          triggerPredatorEncounter(pred);
        }
      } else if (pred.state === "active") {
        anyActive = true;
        // Subtle ongoing pressure on beam while active
        const sideDir = pred.x < WIDTH * 0.5 ? -1 : 1;
        l2.beam.predatorTiltImpulse += sideDir * 0.08 * dt;
        l2.beam.predatorTiltImpulse = clamp(l2.beam.predatorTiltImpulse, -0.22, 0.22);

        if (pred.timer <= 0) {
          pred.state = "hidden";
          pred.duration = 3.2 + Math.random() * 2.8;
          pred.timer = pred.duration;
          occupiedSpots.delete(pred.spotIndex);
        }
      }
    }

    if (!anyActive && l2.disturbanceFlash < 0.15) {
      l2.lastEncounterText =
        l2.beam.dangerLevel === 2
          ? "CRITICAL EDGE! Level the beam immediately!"
          : "Canopy Watch \u2013 Align nodes to steady the crystal";
    }
  }

  function updateLevel2(dt) {
    const l2 = state.level2;
    const beam = l2.beam;

    // Count down Level 2 100-second timer
    l2.timeRemaining = Math.max(0, l2.timeRemaining - dt);
    if (l2.timeRemaining <= 0) {
      l2.loseReason = "time";
      state.phase = "level2-lost";
      keys.ArrowLeft = false;
      keys.ArrowRight = false;
      return;
    }

    // Rotate selected astrolabe node via Left/Right Arrow keys
    const activeNode = l2.nodes[l2.selectedNodeIndex];
    if (keys.ArrowLeft) {
      activeNode.angle = normalizeAngle(activeNode.angle - ASTROLABE.rotationSpeed * dt);
      activeNode.innerAngle = normalizeAngle(
        activeNode.innerAngle + ASTROLABE.rotationSpeed * 0.65 * dt
      );
    }
    if (keys.ArrowRight) {
      activeNode.angle = normalizeAngle(activeNode.angle + ASTROLABE.rotationSpeed * dt);
      activeNode.innerAngle = normalizeAngle(
        activeNode.innerAngle - ASTROLABE.rotationSpeed * 0.65 * dt
      );
    }

    // Evaluate all three interconnected astrolabe nodes
    let alignedCount = 0;
    for (const node of l2.nodes) {
      if (node.disturbanceTimer > 0) {
        node.disturbanceTimer = Math.max(0, node.disturbanceTimer - dt);
        node.shakeOffset = Math.sin(state.time * 42) * 3.5 * (node.disturbanceTimer / 1.65);
      } else {
        node.shakeOffset = 0;
      }

      const angleDiff = Math.abs(shortestAngleDiff(node.angle, node.targetAngle));
      const angleFactor = Math.max(0, 1 - angleDiff / Math.PI);
      node.angleAligned = angleDiff <= 0.22;
      node.colorAligned = node.colorIndex === node.targetColorIndex;
      node.aligned = node.angleAligned && node.colorAligned;

      if (node.aligned) {
        alignedCount += 1;
        if (!node.scored) {
          node.scored = true;
          l2.score += LEVEL2_NODE_POINTS;
          const pigment = PIGMENTS[node.colorIndex];
          state.burstWaves.push({
            x: node.x,
            y: node.y,
            radius: 28,
            maxRadius: 112,
            color: pigment.hex,
            life: 0,
            duration: 0.7,
          });
          state.floatingPopups.push({
            x: node.x,
            y: node.y - 84,
            text: `+${LEVEL2_NODE_POINTS}`,
            subtext: `${node.label} Aligned!`,
            color: pigment.hex,
            life: 0,
            duration: 1.2,
          });
        }
      }

      // Pigment match contributes 40% of node stability, angular accuracy 60%
      const pigmentBonus = node.colorAligned ? 0.4 : 0.05;
      node.stability = clamp(angleFactor * 0.6 + pigmentBonus, 0, 1);
    }

    // Win immediately when all 3 astrolabe nodes are aligned before time runs out
    if (alignedCount === l2.nodes.length) {
      if (!l2.completionBonusAwarded) {
        l2.completionBonusAwarded = true;
        l2.score += LEVEL2_COMPLETION_BONUS;
      }
      state.phase = "level2-won";
      keys.ArrowLeft = false;
      keys.ArrowRight = false;
      return;
    }

    // Decay temporary predator impulse & screen danger flash
    beam.predatorTiltImpulse *= Math.pow(0.24, dt);
    l2.disturbanceFlash = Math.max(0, l2.disturbanceFlash - dt * 1.4);

    // Beam tilts based on imbalance between Left (0), Center (1), and Right (2) nodes
    const leftNode = l2.nodes[0];
    const centerNode = l2.nodes[1];
    const rightNode = l2.nodes[2];

    const leftImbalance = 1 - leftNode.stability;
    const rightImbalance = 1 - rightNode.stability;
    const centerAngleError = shortestAngleDiff(centerNode.angle, centerNode.targetAngle);
    const centerDrift = (1 - centerNode.stability) * Math.sin(centerAngleError) * 0.16;

    beam.targetTilt = clamp(
      (rightImbalance - leftImbalance) * 0.28 + centerDrift + beam.predatorTiltImpulse,
      -0.34,
      0.34
    );

    beam.tilt += (beam.targetTilt - beam.tilt) * Math.min(1, dt * 4.5);

    // Fragile crystal physics along the tilting beam (-1 left edge .. +1 right edge)
    const gravityPull = Math.sin(beam.tilt) * 1.75;
    const centeringRestore =
      Math.abs(beam.tilt) < 0.065 ? -beam.crystalPos * 0.42 : 0;

    beam.crystalVel += (gravityPull + centeringRestore) * dt;
    beam.crystalVel *= Math.pow(0.32, dt);
    beam.crystalPos += beam.crystalVel * dt;

    const absPos = Math.abs(beam.crystalPos);
    beam.dangerLevel = absPos > 0.68 ? 2 : absPos > 0.34 ? 1 : 0;
    beam.edgeShake = absPos > 0.78 ? 1 : Math.max(0, beam.edgeShake - dt * 3);

    // Lose if crystal falls off either edge of the tilting beam
    if (absPos >= 1.0) {
      beam.crystalPos = clamp(beam.crystalPos, -1.04, 1.04);
      l2.loseReason = "crystal";
      state.phase = "level2-lost";
      keys.ArrowLeft = false;
      keys.ArrowRight = false;
      return;
    }

    updateLevel2Predators(dt);
  }

  function update(dt) {
    state.time += dt;
    updateAmbientEffects(dt);

    if (state.phase === "playing") {
      updateLevel1(dt);
    } else if (state.phase === "level2") {
      updateLevel2(dt);
    }
  }

  // =========================================================================
  // Rendering: Chromatic Jungle & Celestial Sky
  // =========================================================================
  function drawBackground(isLevel2 = false) {
    const bgGrad = ctx.createRadialGradient(
      ASTROLABE.x,
      isLevel2 ? 250 : ASTROLABE.y,
      40,
      ASTROLABE.x,
      isLevel2 ? 250 : ASTROLABE.y,
      640
    );
    if (isLevel2) {
      // Predator's Dawn palette: richer dawn-violet, deep teal & emerald horizon
      bgGrad.addColorStop(0, "#143844");
      bgGrad.addColorStop(0.42, "#09212a");
      bgGrad.addColorStop(0.78, "#161130");
      bgGrad.addColorStop(1, "#090717");
    } else {
      bgGrad.addColorStop(0, "#0b2e33");
      bgGrad.addColorStop(0.45, "#061d22");
      bgGrad.addColorStop(0.8, "#05141a");
      bgGrad.addColorStop(1, "#0d0921");
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    const mistSpecs = isLevel2
      ? [
          { x: 160, y: 420, r: 260, color: "rgba(46, 242, 162, 0.13)" },
          { x: 840, y: 420, r: 260, color: "rgba(199, 125, 255, 0.14)" },
          { x: 500, y: 150, r: 300, color: "rgba(255, 209, 102, 0.08)" },
        ]
      : [
          { x: 140, y: 470, r: 240, color: "rgba(46, 242, 162, 0.10)" },
          { x: 860, y: 460, r: 240, color: "rgba(199, 125, 255, 0.11)" },
          { x: 500, y: 120, r: 280, color: "rgba(44, 230, 255, 0.08)" },
        ];

    for (const mist of mistSpecs) {
      const g = ctx.createRadialGradient(mist.x, mist.y, 10, mist.x, mist.y, mist.r);
      g.addColorStop(0, mist.color);
      g.addColorStop(1, "transparent");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }

    for (const star of stars) {
      const twinkle = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(state.time * star.speed + star.phase));
      ctx.fillStyle = `rgba(225, 248, 255, ${twinkle * 0.72})`;
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.radius, 0, TWO_PI);
      ctx.fill();
    }

    if (!isLevel2) {
      ctx.save();
      ctx.translate(ASTROLABE.x, ASTROLABE.y);
      ctx.strokeStyle = "rgba(44, 230, 255, 0.11)";
      ctx.lineWidth = 1;
      for (const r of [ASTROLABE.targetOrbitRadius, ASTROLABE.targetOrbitRadius + 28]) {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, TWO_PI);
        ctx.stroke();
      }

      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * TWO_PI;
        const innerR =
          i % 3 === 0 ? ASTROLABE.targetOrbitRadius - 8 : ASTROLABE.targetOrbitRadius - 4;
        const outerR =
          i % 3 === 0 ? ASTROLABE.targetOrbitRadius + 8 : ASTROLABE.targetOrbitRadius + 4;
        ctx.strokeStyle = i % 3 === 0 ? "rgba(255, 209, 102, 0.28)" : "rgba(44, 230, 255, 0.16)";
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * innerR, Math.sin(a) * innerR);
        ctx.lineTo(Math.cos(a) * outerR, Math.sin(a) * outerR);
        ctx.stroke();
      }
      ctx.restore();
    } else {
      // Celestial navigation points & constellation arcs for Level 2
      ctx.save();
      ctx.strokeStyle = "rgba(255, 209, 102, 0.16)";
      ctx.setLineDash([4, 8]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(level2Waypoints[0].x, level2Waypoints[0].y);
      ctx.lineTo(500, 184);
      ctx.lineTo(level2Waypoints[1].x, level2Waypoints[1].y);
      ctx.stroke();
      ctx.setLineDash([]);

      for (const wp of level2Waypoints) {
        const p = PIGMENTS[wp.colorIndex];
        const pulse = 0.7 + 0.3 * Math.sin(state.time * 2.5 + wp.phase);
        ctx.fillStyle = p.hex;
        ctx.shadowColor = p.hex;
        ctx.shadowBlur = 12 * pulse;
        drawStarShape(wp.x, wp.y, 4, wp.radius * 1.9, wp.radius * 0.75, state.time * 0.4);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawJungleLeaf(x, y, scale, angle, fillColor, veinColor) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(38, -36, 98, -28, 132, 0);
    ctx.bezierCurveTo(98, 28, 38, 36, 0, 0);
    ctx.closePath();

    ctx.fillStyle = fillColor;
    ctx.fill();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.quadraticCurveTo(64, -2, 120, 0);
    ctx.strokeStyle = veinColor;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.lineWidth = 1;
    for (const vx of [34, 62, 90]) {
      ctx.beginPath();
      ctx.moveTo(vx, 0);
      ctx.lineTo(vx + 16, -13);
      ctx.moveTo(vx, 0);
      ctx.lineTo(vx + 16, 13);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawGlowingVine(vine) {
    const pigment = PIGMENTS[vine.colorIndex];
    const sway = Math.sin(state.time * 1.1 + vine.phase) * 10;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(vine.startX, vine.startY);
    ctx.quadraticCurveTo(
      vine.startX + vine.curve + sway,
      vine.length * 0.52,
      vine.startX + sway * 1.3,
      vine.length
    );

    ctx.strokeStyle = "#0f4e43";
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.strokeStyle = pigment.glow;
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    for (const t of [0.35, 0.65, 0.96]) {
      const inv = 1 - t;
      const ctrlX = vine.startX + vine.curve + sway;
      const ctrlY = vine.length * 0.52;
      const endX = vine.startX + sway * 1.3;
      const endY = vine.length;

      const bx = inv * inv * vine.startX + 2 * inv * t * ctrlX + t * t * endX;
      const by = inv * inv * vine.startY + 2 * inv * t * ctrlY + t * t * endY;
      const pulse = 0.65 + 0.35 * Math.sin(state.time * 2.4 + vine.phase + t * 4);

      ctx.globalAlpha = 0.85 * pulse;
      ctx.fillStyle = pigment.hex;
      ctx.shadowColor = pigment.hex;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(bx, by, t > 0.9 ? 4.5 : 3, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawJungleEnvironment(isLevel2 = false) {
    const activeVines = isLevel2 ? vines.concat(level2ExtraVines) : vines;
    for (const vine of activeVines) {
      drawGlowingVine(vine);
    }

    const activeFoliage = isLevel2
      ? foliageClusters.concat(level2ExtraFoliage)
      : foliageClusters;

    for (const leaf of activeFoliage) {
      const sway = Math.sin(state.time * 1.0 + leaf.phase) * 0.055;
      drawJungleLeaf(leaf.x, leaf.y, leaf.scale, leaf.baseAngle + sway, leaf.color, leaf.vein);
      drawJungleLeaf(
        leaf.x,
        leaf.y + 14,
        leaf.scale * 0.78,
        leaf.baseAngle + sway * 1.3 + (leaf.x < WIDTH / 2 ? -0.35 : 0.35),
        "#082924",
        leaf.vein
      );
    }

    for (const spore of spores) {
      const pigment = PIGMENTS[spore.colorIndex];
      const glowPulse = 0.45 + 0.55 * Math.sin(state.time * 2.2 + spore.phase);
      const boost = 1 + state.alignmentPulse * 0.45;

      ctx.save();
      ctx.globalAlpha = glowPulse * 0.75;
      ctx.fillStyle = pigment.hex;
      ctx.shadowColor = pigment.hex;
      ctx.shadowBlur = 10 * boost;
      ctx.beginPath();
      ctx.arc(spore.x, spore.y, spore.radius * boost, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }
  }

  // =========================================================================
  // Rendering: Level 1 Astrolabe, Targets & HUD
  // =========================================================================
  function drawStarShape(x, y, spikes, outerRadius, innerRadius, rotation) {
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerRadius : innerRadius;
      const a = rotation + (i * Math.PI) / spikes;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawTargetStarBearing() {
    const target = getCurrentTarget();
    if (!target) return;

    const reqPigment = PIGMENTS[target.colorIndex];
    const targetRing = state.rings[target.ringIndex];
    const isSuccess = state.isTransitioning;
    const tx = ASTROLABE.x + Math.cos(target.angle) * ASTROLABE.targetOrbitRadius;
    const ty = ASTROLABE.y + Math.sin(target.angle) * ASTROLABE.targetOrbitRadius;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(ASTROLABE.x, ASTROLABE.y);
    ctx.lineTo(tx, ty);

    if (isSuccess) {
      ctx.strokeStyle = reqPigment.hex;
      ctx.lineWidth = 4.5 + Math.sin(state.time * 10) * 1.2;
      ctx.shadowColor = reqPigment.hex;
      ctx.shadowBlur = 24;
    } else {
      ctx.setLineDash([7, 7]);
      ctx.strokeStyle = reqPigment.glow;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 2;
    }
    ctx.stroke();
    ctx.restore();

    const dockX = ASTROLABE.x + Math.cos(target.angle) * targetRing.radius;
    const dockY = ASTROLABE.y + Math.sin(target.angle) * targetRing.radius;
    ctx.save();
    ctx.strokeStyle = reqPigment.hex;
    ctx.globalAlpha = isSuccess ? 0.95 : 0.65;
    ctx.lineWidth = 2;
    ctx.setLineDash(isSuccess ? [] : [3, 3]);
    ctx.beginPath();
    ctx.arc(dockX, dockY, 13, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();

    const pulse = 1 + 0.14 * Math.sin(state.time * 3.4);
    const boost = 1 + state.alignmentPulse * 0.4;

    ctx.save();
    const aura = ctx.createRadialGradient(tx, ty, 4, tx, ty, 38 * boost);
    aura.addColorStop(0, reqPigment.glow);
    aura.addColorStop(0.55, reqPigment.soft);
    aura.addColorStop(1, "transparent");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(tx, ty, 38 * boost, 0, TWO_PI);
    ctx.fill();

    ctx.translate(tx, ty);
    ctx.rotate(state.time * (isSuccess ? 2.4 : 0.65));
    ctx.strokeStyle = reqPigment.hex;
    ctx.lineWidth = isSuccess ? 3 : 1.8;
    ctx.setLineDash(isSuccess ? [] : [5, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, 22 * pulse, 0, TWO_PI);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.shadowColor = reqPigment.hex;
    ctx.shadowBlur = isSuccess ? 26 : 14;
    ctx.fillStyle = reqPigment.hex;
    drawStarShape(0, 0, 5, 14 * boost, 6.2 * boost, -Math.PI / 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    drawStarShape(0, 0, 5, 6, 2.7, -Math.PI / 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    const badgeX = tx + Math.cos(target.angle) * 32;
    const badgeY = ty + Math.sin(target.angle) * 32;
    ctx.fillStyle = "rgba(5, 22, 24, 0.85)";
    ctx.strokeStyle = reqPigment.hex;
    ctx.lineWidth = 1.4;
    roundRect(ctx, badgeX - 28, badgeY - 11, 56, 22, 11);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#eefaf6";
    ctx.font = "bold 11px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${targetRing.label} [${targetRing.keyHint}]`, badgeX, badgeY + 0.5);
    ctx.restore();
  }

  function drawBurstAndPopups() {
    for (const wave of state.burstWaves) {
      const progress = wave.life / wave.duration;
      const r = wave.radius + (wave.maxRadius - wave.radius) * progress;
      ctx.save();
      ctx.globalAlpha = (1 - progress) * 0.72;
      ctx.strokeStyle = wave.color;
      ctx.lineWidth = 3.5 * (1 - progress * 0.6);
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, r, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    }

    for (const popup of state.floatingPopups) {
      const progress = popup.life / popup.duration;
      const alpha = progress < 0.7 ? 1 : 1 - (progress - 0.7) / 0.3;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.textAlign = "center";
      ctx.font = "bold 18px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = popup.color;
      ctx.shadowBlur = 10;
      ctx.fillText(popup.text, popup.x, popup.y);

      ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = popup.color;
      ctx.fillText(popup.subtext, popup.x, popup.y + 16);
      ctx.restore();
    }
  }

  function drawAstrolabe() {
    const target = getCurrentTarget();
    const reqPigment = target ? PIGMENTS[target.colorIndex] : PIGMENTS[0];

    for (let i = state.rings.length - 1; i >= 0; i--) {
      const ring = state.rings[i];
      const isSelected = i === state.selectedRingIndex;
      const isTargetRing = target && i === target.ringIndex;
      const pigment = PIGMENTS[ring.colorIndex];

      ctx.save();
      ctx.translate(ASTROLABE.x, ASTROLABE.y);

      ctx.beginPath();
      ctx.arc(0, 0, ring.radius, 0, TWO_PI);
      ctx.strokeStyle = "rgba(8, 28, 34, 0.88)";
      ctx.lineWidth = ring.bandWidth;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, ring.radius, 0, TWO_PI);
      ctx.strokeStyle = pigment.hex;
      ctx.globalAlpha = ring.aligned ? 0.65 : isSelected ? 0.44 : 0.22;
      ctx.lineWidth = ring.bandWidth - 6;
      if (ring.aligned || isSelected) {
        ctx.shadowColor = pigment.hex;
        ctx.shadowBlur = ring.aligned ? 22 : 12;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      if (isTargetRing && !isSelected && state.phase === "playing") {
        const hintPulse = 0.35 + 0.3 * Math.sin(state.time * 4.5);
        ctx.globalAlpha = hintPulse;
        ctx.strokeStyle = reqPigment.hex;
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, ring.radius, 0, TWO_PI);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (isSelected) {
        ctx.globalAlpha = 0.92;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, ring.radius + ring.bandWidth * 0.5 + 3, 0, TWO_PI);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.save();
      ctx.rotate(ring.angle);
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = pigment.hex;
      ctx.lineWidth = 1.4;
      for (let t = 0; t < 12; t++) {
        if (t === 0) continue;
        const ta = (t / 12) * TWO_PI;
        const r1 = ring.radius - ring.bandWidth * 0.34;
        const r2 = ring.radius + ring.bandWidth * 0.34;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ta) * r1, Math.sin(ta) * r1);
        ctx.lineTo(Math.cos(ta) * r2, Math.sin(ta) * r2);
        ctx.stroke();
      }

      ctx.globalAlpha = isSelected ? 0.88 : 0.4;
      ctx.strokeStyle = ring.aligned ? reqPigment.hex : pigment.hex;
      ctx.lineWidth = isSelected ? 2.4 : 1.4;
      ctx.setLineDash(ring.aligned ? [] : [4, 5]);
      ctx.beginPath();
      ctx.moveTo(ASTROLABE.coreRadius + 4, 0);
      ctx.lineTo(ring.radius - 10, 0);
      ctx.stroke();
      ctx.setLineDash([]);

      const mx = ring.radius;

      if (ring.aligned) {
        const pulse = 1 + 0.16 * Math.sin(state.time * 6 + i);
        ctx.globalAlpha = 0.8;
        ctx.fillStyle = pigment.glow;
        ctx.beginPath();
        ctx.arc(mx, 0, 18 * pulse, 0, TWO_PI);
        ctx.fill();
      }

      if (ring.angleAligned && !ring.colorAligned) {
        ctx.globalAlpha = 0.95;
        ctx.strokeStyle = reqPigment.hex;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(mx, 0, 15, 0, TWO_PI);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.globalAlpha = 1;
      ctx.shadowColor = pigment.hex;
      ctx.shadowBlur = ring.aligned ? 18 : 8;
      ctx.fillStyle = pigment.hex;
      ctx.beginPath();
      ctx.moveTo(mx + 15, 0);
      ctx.lineTo(mx - 4, -9);
      ctx.lineTo(mx - 10, 0);
      ctx.lineTo(mx - 4, 9);
      ctx.closePath();
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.fillStyle = ring.aligned ? "#ffffff" : "rgba(255, 255, 255, 0.75)";
      ctx.beginPath();
      ctx.arc(mx, 0, ring.aligned ? 4.2 : 3, 0, TWO_PI);
      ctx.fill();

      ctx.restore();
      ctx.restore();
    }

    drawAstrolabeCore();
  }

  function drawAstrolabeCore() {
    const activeRing = state.rings[state.selectedRingIndex];
    const activePigment = PIGMENTS[activeRing.colorIndex];
    const target = getCurrentTarget();
    const targetPigment = target ? PIGMENTS[target.colorIndex] : activePigment;
    const corePigment = state.isTransitioning ? targetPigment : activePigment;

    ctx.save();
    ctx.translate(ASTROLABE.x, ASTROLABE.y);

    const coreGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, ASTROLABE.coreRadius);
    coreGrad.addColorStop(0, "#194f4a");
    coreGrad.addColorStop(0.7, "#0b272a");
    coreGrad.addColorStop(1, "#061519");

    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(0, 0, ASTROLABE.coreRadius, 0, TWO_PI);
    ctx.fill();

    ctx.strokeStyle = corePigment.hex;
    ctx.lineWidth = state.isTransitioning ? 3.2 : 2;
    ctx.shadowColor = corePigment.hex;
    ctx.shadowBlur = state.isTransitioning ? 22 : 10;
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.save();
    ctx.rotate(activeRing.angle);
    ctx.fillStyle = activePigment.hex;
    ctx.beginPath();
    ctx.moveTo(25, 0);
    ctx.lineTo(7, -4.5);
    ctx.lineTo(7, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = corePigment.hex;
    ctx.beginPath();
    ctx.arc(0, 0, 9 + state.alignmentPulse * 3, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    ctx.arc(-2.2, -2.2, 3, 0, TWO_PI);
    ctx.fill();

    ctx.restore();
  }

  function drawTopBarHUD() {
    const targetNum = Math.min(state.currentTargetIndex + 1, TOTAL_TARGETS);
    const isLowTime = state.timeRemaining <= 15;

    ctx.save();
    ctx.fillStyle = "rgba(5, 21, 24, 0.82)";
    ctx.strokeStyle = isLowTime ? "#ff6b6b" : "rgba(44, 230, 255, 0.28)";
    ctx.lineWidth = 1.4;
    roundRect(ctx, 18, 12, WIDTH - 36, 52, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#9fd4cb";
    ctx.font = "bold 11px 'Trebuchet MS', sans-serif";
    ctx.fillText("TIME LEFT", 36, 30);

    ctx.fillStyle = isLowTime
      ? Math.sin(state.time * 8) > 0
        ? "#ff6b6b"
        : "#ffd166"
      : "#eefaf6";
    ctx.font = "bold 20px 'Trebuchet MS', sans-serif";
    ctx.fillText(formatTime(state.timeRemaining), 36, 52);

    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd166";
    ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
    ctx.fillText(LEVEL_TITLE.toUpperCase(), WIDTH * 0.5, 27);

    const pipSpacing = 34;
    const startX = WIDTH * 0.5 - ((TOTAL_TARGETS - 1) * pipSpacing) / 2;
    const pipY = 46;

    for (let i = 0; i < TOTAL_TARGETS; i++) {
      const t = state.targets[i];
      const px = startX + i * pipSpacing;
      const isCurrent = i === state.currentTargetIndex && state.phase === "playing";
      const pigment = t ? PIGMENTS[t.colorIndex] : PIGMENTS[0];

      if (i < TOTAL_TARGETS - 1) {
        ctx.strokeStyle = t && t.completed ? "#2ef2a2" : "rgba(182, 220, 213, 0.25)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px + 9, pipY);
        ctx.lineTo(px + pipSpacing - 9, pipY);
        ctx.stroke();
      }

      if (t && t.completed) {
        ctx.fillStyle = "#2ef2a2";
        drawStarShape(px, pipY, 5, 9, 4.2, -Math.PI / 2);
        ctx.fill();
      } else if (isCurrent) {
        const pulse = 1 + 0.14 * Math.sin(state.time * 5);
        ctx.strokeStyle = pigment.hex;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, pipY, 9 * pulse, 0, TWO_PI);
        ctx.stroke();

        ctx.fillStyle = pigment.hex;
        ctx.beginPath();
        ctx.arc(px, pipY, 4.5, 0, TWO_PI);
        ctx.fill();
      } else {
        ctx.strokeStyle = "rgba(182, 220, 213, 0.4)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(px, pipY, 6.5, 0, TWO_PI);
        ctx.stroke();
      }
    }

    ctx.textAlign = "right";
    ctx.fillStyle = "#9fd4cb";
    ctx.font = "bold 11px 'Trebuchet MS', sans-serif";
    ctx.fillText(`TARGET ${targetNum} / ${TOTAL_TARGETS}`, WIDTH - 140, 30);

    ctx.fillStyle = "#2ce6ff";
    ctx.font = "bold 18px 'Trebuchet MS', sans-serif";
    ctx.fillText(`${state.currentTargetIndex} Done`, WIDTH - 140, 52);

    ctx.fillStyle = "#9fd4cb";
    ctx.font = "bold 11px 'Trebuchet MS', sans-serif";
    ctx.fillText("SCORE", WIDTH - 36, 30);

    ctx.fillStyle = "#ffd166";
    ctx.font = "bold 20px 'Trebuchet MS', sans-serif";
    ctx.fillText(String(state.score), WIDTH - 36, 52);

    ctx.restore();
  }

  function drawSideHUD() {
    const activeRing = state.rings[state.selectedRingIndex];
    const activePigment = PIGMENTS[activeRing.colorIndex];
    const target = getCurrentTarget();
    const targetRing = target ? state.rings[target.ringIndex] : activeRing;
    const targetPigment = target ? PIGMENTS[target.colorIndex] : activePigment;

    ctx.save();

    const lx = 18;
    const ly = 78;
    const lw = 226;
    const lh = 178;

    ctx.fillStyle = "rgba(5, 22, 24, 0.78)";
    ctx.strokeStyle = "rgba(44, 230, 255, 0.25)";
    ctx.lineWidth = 1.2;
    roundRect(ctx, lx, ly, lw, lh, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#9fd4cb";
    ctx.font = "bold 11px 'Trebuchet MS', sans-serif";
    ctx.fillText("SELECTED RING & PIGMENT", lx + 14, ly + 22);

    state.rings.forEach((ring, idx) => {
      const rowY = ly + 46 + idx * 28;
      const isSelected = idx === state.selectedRingIndex;
      const isTarget = target && idx === target.ringIndex;
      const p = PIGMENTS[ring.colorIndex];

      if (isSelected) {
        ctx.fillStyle = "rgba(255, 255, 255, 0.09)";
        roundRect(ctx, lx + 10, rowY - 15, lw - 20, 23, 6);
        ctx.fill();
      }

      ctx.fillStyle = p.hex;
      ctx.beginPath();
      ctx.arc(lx + 24, rowY - 4, 6, 0, TWO_PI);
      ctx.fill();

      ctx.fillStyle = isSelected ? "#ffffff" : "#b8d6d0";
      ctx.font = `${isSelected ? "bold" : "normal"} 13px 'Trebuchet MS', sans-serif`;
      ctx.fillText(`[${ring.keyHint}] ${ring.label}`, lx + 38, rowY);

      if (isTarget) {
        ctx.fillStyle = targetPigment.hex;
        ctx.font = "bold 10px 'Trebuchet MS', sans-serif";
        ctx.fillText("TARGET", lx + lw - 54, rowY);
      }
    });

    ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
    ctx.beginPath();
    ctx.moveTo(lx + 14, ly + 124);
    ctx.lineTo(lx + lw - 14, ly + 124);
    ctx.stroke();

    ctx.fillStyle = "#eefaf6";
    ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
    ctx.fillText(`Ring: ${activeRing.label} [${activeRing.keyHint}]`, lx + 14, ly + 144);

    ctx.fillStyle = activePigment.hex;
    ctx.fillText(`Pigment: ${activePigment.name}`, lx + 14, ly + 163);

    const rw = 226;
    const rx = WIDTH - rw - 18;
    const rh = 178;

    ctx.fillStyle = "rgba(5, 22, 24, 0.78)";
    ctx.strokeStyle = targetRing.aligned ? "#2ef2a2" : "rgba(44, 230, 255, 0.25)";
    ctx.lineWidth = targetRing.aligned ? 2 : 1.2;
    roundRect(ctx, rx, ly, rw, rh, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#9fd4cb";
    ctx.font = "bold 11px 'Trebuchet MS', sans-serif";
    ctx.fillText("ACTIVE STAR TARGET", rx + 14, ly + 22);

    ctx.fillStyle = targetPigment.hex;
    ctx.beginPath();
    ctx.arc(rx + 24, ly + 44, 7, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = "#eefaf6";
    ctx.font = "bold 13px 'Trebuchet MS', sans-serif";
    ctx.fillText(`Ring: ${targetRing.label} [${targetRing.keyHint}]`, rx + 38, ly + 48);

    ctx.fillStyle = targetPigment.hex;
    ctx.fillText(`Color: ${targetPigment.name}`, rx + 14, ly + 72);

    ctx.fillStyle = "#9fd4cb";
    ctx.font = "bold 11px 'Trebuchet MS', sans-serif";
    ctx.fillText(`ALIGNMENT ACCURACY: ${state.lastAccuracy}%`, rx + 14, ly + 100);

    ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
    roundRect(ctx, rx + 14, ly + 108, rw - 28, 10, 5);
    ctx.fill();

    const accRatio = Math.max(0, Math.min(1, state.lastAccuracy / 100));
    ctx.fillStyle = targetRing.angleAligned
      ? "#2ef2a2"
      : accRatio > 0.7
      ? "#ffd166"
      : "#2ce6ff";
    if (accRatio > 0) {
      roundRect(ctx, rx + 14, ly + 108, Math.max(8, (rw - 28) * accRatio), 10, 5);
      ctx.fill();
    }

    let hintText = "Rotate (\u2190/\u2192) toward the star";
    let hintColor = "#ffd166";

    if (state.isTransitioning || targetRing.aligned) {
      hintText = "Perfect Alignment!";
      hintColor = "#2ef2a2";
    } else if (state.selectedRingIndex !== target.ringIndex) {
      hintText = `Select ${targetRing.label} Ring [${targetRing.keyHint}]`;
      hintColor = "#ff9f68";
    } else if (targetRing.angleAligned && !targetRing.colorAligned) {
      hintText = "Direction locked! Press SPACE";
      hintColor = targetPigment.hex;
    } else if (!targetRing.angleAligned && targetRing.colorAligned) {
      hintText = "Pigment matched! Rotate \u2190/\u2192";
      hintColor = "#2ce6ff";
    }

    ctx.fillStyle = hintColor;
    ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
    ctx.fillText(hintText, rx + 14, ly + 144);

    ctx.fillStyle = "#9fd4cb";
    ctx.font = "11px 'Trebuchet MS', sans-serif";
    ctx.fillText("Click ring or A/S/D \u2022 SPACE shifts", rx + 14, ly + 163);

    ctx.restore();
  }

  // =========================================================================
  // Rendering: Level 2 Interconnected Nodes, Crystal Beam & Predator Eyes
  // =========================================================================
  function drawLevel2Connections() {
    const l2 = state.level2;
    const [leftNode, centerNode, rightNode] = l2.nodes;
    const pairs = [
      [leftNode, centerNode],
      [centerNode, rightNode],
      [leftNode, rightNode],
    ];

    ctx.save();
    for (const [a, b] of pairs) {
      const avgStability = (a.stability + b.stability) * 0.5;
      const bothAligned = a.aligned && b.aligned;
      const colorA = PIGMENTS[a.colorIndex].hex;
      const colorB = PIGMENTS[b.colorIndex].hex;

      const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
      grad.addColorStop(0, colorA);
      grad.addColorStop(1, colorB);

      ctx.strokeStyle = grad;
      ctx.globalAlpha = bothAligned ? 0.9 : 0.25 + avgStability * 0.35;
      ctx.lineWidth = bothAligned ? 4 : 2;
      if (!bothAligned) ctx.setLineDash([8, 6]);
      else ctx.setLineDash([]);

      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      // Animated energy pulse traveling along the connection
      const flowT = (state.time * 0.65) % 1;
      const px = a.x + (b.x - a.x) * flowT;
      const py = a.y + (b.y - a.y) * flowT;
      ctx.setLineDash([]);
      ctx.fillStyle = bothAligned ? "#ffffff" : colorA;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.arc(px, py, bothAligned ? 3.8 : 2.5, 0, TWO_PI);
      ctx.fill();
    }

    // Tether lines from outer nodes & center node down to the balancing beam
    const beam = l2.beam;
    const cosT = Math.cos(beam.tilt);
    const sinT = Math.sin(beam.tilt);
    const leftEndX = beam.x - cosT * (beam.halfLength - 18);
    const leftEndY = beam.y - sinT * (beam.halfLength - 18);
    const rightEndX = beam.x + cosT * (beam.halfLength - 18);
    const rightEndY = beam.y + sinT * (beam.halfLength - 18);

    const tethers = [
      { node: leftNode, bx: leftEndX, by: leftEndY },
      { node: centerNode, bx: beam.x, by: beam.y },
      { node: rightNode, bx: rightEndX, by: rightEndY },
    ];

    for (const tether of tethers) {
      const p = PIGMENTS[tether.node.colorIndex];
      ctx.strokeStyle = p.hex;
      ctx.globalAlpha = tether.node.disturbanceTimer > 0 ? 0.85 : 0.34 + tether.node.stability * 0.3;
      ctx.lineWidth = tether.node.aligned ? 2.4 : 1.5;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.moveTo(tether.node.x, tether.node.y + tether.node.outerRadius);
      ctx.lineTo(tether.bx, tether.by);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawLevel2Nodes() {
    const l2 = state.level2;

    l2.nodes.forEach((node, idx) => {
      const isSelected = idx === l2.selectedNodeIndex;
      const pigment = PIGMENTS[node.colorIndex];
      const reqPigment = PIGMENTS[node.targetColorIndex];
      const nx = node.x + node.shakeOffset;
      const ny = node.y;

      // Orbit track & star-bearing target for this node
      const tx = nx + Math.cos(node.targetAngle) * node.orbitRadius;
      const ty = ny + Math.sin(node.targetAngle) * node.orbitRadius;

      ctx.save();
      ctx.strokeStyle = "rgba(44, 230, 255, 0.16)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(nx, ny, node.orbitRadius, 0, TWO_PI);
      ctx.stroke();

      // Target guide ray
      ctx.beginPath();
      ctx.moveTo(nx, ny);
      ctx.lineTo(tx, ty);
      ctx.strokeStyle = node.aligned ? reqPigment.hex : reqPigment.glow;
      ctx.globalAlpha = node.aligned ? 0.9 : 0.42;
      ctx.lineWidth = node.aligned ? 3 : 1.6;
      if (!node.aligned) ctx.setLineDash([5, 5]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Target star beacon
      ctx.translate(tx, ty);
      ctx.rotate(state.time * (node.aligned ? 2.2 : 0.6));
      ctx.fillStyle = reqPigment.hex;
      ctx.shadowColor = reqPigment.hex;
      ctx.shadowBlur = node.aligned ? 20 : 10;
      drawStarShape(0, 0, 5, 11, 4.8, -Math.PI / 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      drawStarShape(0, 0, 5, 4.5, 2, -Math.PI / 2);
      ctx.fill();
      ctx.restore();

      // Draw concentric rotating rings of this node
      ctx.save();
      ctx.translate(nx, ny);

      // Disturbance red danger aura when struck by a predator
      if (node.disturbanceTimer > 0) {
        const pulse = 0.55 + 0.45 * Math.sin(state.time * 18);
        ctx.strokeStyle = "#ff5c7a";
        ctx.globalAlpha = pulse * 0.85;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, node.outerRadius + 12, 0, TWO_PI);
        ctx.stroke();
      }

      // Selection highlight ring
      if (isSelected) {
        ctx.globalAlpha = 0.92;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, node.outerRadius + 10, 0, TWO_PI);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Outer rotating ring
      ctx.beginPath();
      ctx.arc(0, 0, node.outerRadius, 0, TWO_PI);
      ctx.strokeStyle = "rgba(8, 28, 34, 0.9)";
      ctx.lineWidth = 15;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, node.outerRadius, 0, TWO_PI);
      ctx.strokeStyle = pigment.hex;
      ctx.globalAlpha = node.aligned ? 0.72 : isSelected ? 0.48 : 0.28;
      ctx.lineWidth = 10;
      if (node.aligned || isSelected) {
        ctx.shadowColor = pigment.hex;
        ctx.shadowBlur = node.aligned ? 18 : 10;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Inner rotating ring
      ctx.beginPath();
      ctx.arc(0, 0, node.innerRadius, 0, TWO_PI);
      ctx.strokeStyle = "rgba(8, 28, 34, 0.9)";
      ctx.lineWidth = 12;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, node.innerRadius, 0, TWO_PI);
      ctx.strokeStyle = pigment.hex;
      ctx.globalAlpha = node.aligned ? 0.65 : 0.34;
      ctx.lineWidth = 7;
      ctx.stroke();

      // Inner ring counter-rotating tick marks
      ctx.save();
      ctx.rotate(node.innerAngle);
      ctx.globalAlpha = 0.65;
      ctx.strokeStyle = "#eefaf6";
      ctx.lineWidth = 1.4;
      for (let t = 0; t < 6; t++) {
        const ta = (t / 6) * TWO_PI;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ta) * (node.innerRadius - 4), Math.sin(ta) * (node.innerRadius - 4));
        ctx.lineTo(Math.cos(ta) * (node.innerRadius + 4), Math.sin(ta) * (node.innerRadius + 4));
        ctx.stroke();
      }
      ctx.restore();

      // Outer ring directional pointer & alignment indicator
      ctx.save();
      ctx.rotate(node.angle);
      ctx.globalAlpha = isSelected ? 0.9 : 0.55;
      ctx.strokeStyle = node.aligned ? reqPigment.hex : pigment.hex;
      ctx.lineWidth = 2;
      ctx.setLineDash(node.aligned ? [] : [4, 4]);
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(node.outerRadius - 6, 0);
      ctx.stroke();
      ctx.setLineDash([]);

      if (node.angleAligned && !node.colorAligned) {
        ctx.strokeStyle = reqPigment.hex;
        ctx.lineWidth = 2.2;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.arc(node.outerRadius, 0, 12, 0, TWO_PI);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.fillStyle = pigment.hex;
      ctx.shadowColor = pigment.hex;
      ctx.shadowBlur = node.aligned ? 16 : 6;
      ctx.beginPath();
      ctx.moveTo(node.outerRadius + 13, 0);
      ctx.lineTo(node.outerRadius - 4, -7);
      ctx.lineTo(node.outerRadius - 8, 0);
      ctx.lineTo(node.outerRadius - 4, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Core node jewel & key badge
      ctx.fillStyle = "#082024";
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = node.aligned ? "#2ef2a2" : pigment.hex;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = "#eefaf6";
      ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(node.keyHint, 0, 0.5);

      // Node title pill below node
      ctx.fillStyle = isSelected ? "#ffffff" : "#9fd4cb";
      ctx.font = `${isSelected ? "bold" : "normal"} 12px 'Trebuchet MS', sans-serif`;
      ctx.fillText(node.label, 0, node.outerRadius + 24);
      ctx.restore();
    });
  }

  function drawCrystalBalancingBeam() {
    const beam = state.level2.beam;
    const shakeY = beam.edgeShake * Math.sin(state.time * 48) * 3;
    const bx = beam.x;
    const by = beam.y + shakeY;

    const dangerColors = ["#2ef2a2", "#ffd166", "#ff5c7a"];
    const statusColor = dangerColors[beam.dangerLevel];

    ctx.save();
    // Fulcrum pedestal
    ctx.fillStyle = "#0a2a2d";
    ctx.strokeStyle = "rgba(44, 230, 255, 0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx, by + 4);
    ctx.lineTo(bx - 28, by + 54);
    ctx.lineTo(bx + 28, by + 54);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tilting beam
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(beam.tilt);

    // Center safe-zone bracket
    ctx.fillStyle = "rgba(46, 242, 162, 0.16)";
    roundRect(ctx, -56, -12, 112, 24, 6);
    ctx.fill();

    // Danger zone indicators near both edges
    if (beam.dangerLevel > 0) {
      const warnAlpha = 0.25 + 0.35 * Math.abs(Math.sin(state.time * 8));
      ctx.fillStyle = `rgba(255, 92, 122, ${warnAlpha})`;
      roundRect(ctx, -beam.halfLength, -9, 58, 18, 5);
      ctx.fill();
      roundRect(ctx, beam.halfLength - 58, -9, 58, 18, 5);
      ctx.fill();
    }

    // Beam body
    const beamGrad = ctx.createLinearGradient(-beam.halfLength, 0, beam.halfLength, 0);
    beamGrad.addColorStop(0, "#ff5c7a");
    beamGrad.addColorStop(0.24, "#174b4e");
    beamGrad.addColorStop(0.5, "#2ce6ff");
    beamGrad.addColorStop(0.76, "#174b4e");
    beamGrad.addColorStop(1, "#ff5c7a");

    ctx.fillStyle = "#082226";
    ctx.strokeStyle = beamGrad;
    ctx.lineWidth = 3;
    roundRect(ctx, -beam.halfLength, -8, beam.halfLength * 2, 16, 8);
    ctx.fill();
    ctx.stroke();

    // Center tick mark
    ctx.strokeStyle = "#2ef2a2";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(0, 14);
    ctx.stroke();

    // Fragile glowing crystal payload sitting on the beam
    const cx = beam.crystalPos * (beam.halfLength - 18);
    const cy = -24;
    const pulse = 1 + 0.1 * Math.sin(state.time * 5);

    const aura = ctx.createRadialGradient(cx, cy, 4, cx, cy, 34);
    aura.addColorStop(0, statusColor);
    aura.addColorStop(1, "transparent");
    ctx.fillStyle = aura;
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, TWO_PI);
    ctx.fill();

    ctx.globalAlpha = 1;
    ctx.shadowColor = statusColor;
    ctx.shadowBlur = beam.dangerLevel === 2 ? 24 : 14;
    ctx.fillStyle = statusColor;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 18 * pulse);
    ctx.lineTo(cx + 13 * pulse, cy);
    ctx.lineTo(cx, cy + 16 * pulse);
    ctx.lineTo(cx - 13 * pulse, cy);
    ctx.closePath();
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.fillStyle = "#ffffff";
    ctx.globalAlpha = 0.82;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 11);
    ctx.lineTo(cx + 5, cy - 1);
    ctx.lineTo(cx, cy + 7);
    ctx.lineTo(cx - 5, cy - 1);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    // Balance guidance label beneath the beam
    ctx.textAlign = "center";
    ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = statusColor;
    const balanceLabel =
      beam.dangerLevel === 2
        ? "WARNING: CRYSTAL AT EDGE! LEVEL NODES!"
        : beam.dangerLevel === 1
        ? "Crystal Drifting \u2013 Adjust Nodes to Center"
        : "Crystal Balanced Near Center";
    ctx.fillText(balanceLabel, bx, by + 74);
    ctx.restore();
  }

  function drawCamouflagePredators() {
    const l2 = state.level2;

    for (const pred of l2.predators) {
      if (pred.state === "hidden") continue;

      const isWarning = pred.state === "warning";
      const isActive = pred.state === "active";
      const eyeColor = isActive ? "#ff4d6d" : "#ffb703";
      const openRatio = isWarning
        ? clamp(1 - pred.timer / pred.duration, 0.15, 0.85)
        : 1;
      const pulse = 0.65 + 0.35 * Math.sin(state.time * (isActive ? 14 : 7) + pred.blinkPhase);

      ctx.save();
      // Subtle threat sightline toward targeted node during warning/active
      const targetNode = l2.nodes[pred.targetNodeIndex];
      if (targetNode) {
        ctx.strokeStyle = eyeColor;
        ctx.globalAlpha = isActive ? 0.42 * pulse : 0.22 * pulse;
        ctx.lineWidth = isActive ? 2.2 : 1.3;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(pred.x, pred.y);
        ctx.lineTo(targetNode.x, targetNode.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Danger ring around predator eyes in the vines
      ctx.globalAlpha = pulse * (isActive ? 0.9 : 0.72);
      ctx.strokeStyle = eyeColor;
      ctx.lineWidth = isActive ? 2.5 : 1.8;
      ctx.beginPath();
      ctx.arc(pred.x, pred.y, isActive ? 28 : 24, 0, TWO_PI);
      ctx.stroke();

      // Camouflaged slit predator eyes
      ctx.shadowColor = eyeColor;
      ctx.shadowBlur = isActive ? 20 : 12;
      ctx.fillStyle = eyeColor;

      for (const offsetX of [-10, 10]) {
        ctx.save();
        ctx.translate(pred.x + offsetX, pred.y);
        ctx.rotate(offsetX < 0 ? 0.18 : -0.18);
        ctx.beginPath();
        ctx.ellipse(0, 0, 7.5, 4.5 * openRatio, 0, 0, TWO_PI);
        ctx.fill();

        // Vertical slit pupil
        ctx.shadowBlur = 0;
        ctx.fillStyle = "#16050b";
        ctx.beginPath();
        ctx.ellipse(0, 0, 1.6, 3.8 * openRatio, 0, 0, TWO_PI);
        ctx.fill();
        ctx.restore();
      }

      // Warning / Active danger tag
      ctx.shadowBlur = 0;
      ctx.fillStyle = eyeColor;
      ctx.font = "bold 11px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(isActive ? "! PREDATOR !" : "WATCH VINES", pred.x, pred.y - 34);
      ctx.restore();
    }

    // Screen-edge crimson vignette flash during active disturbance
    if (l2.disturbanceFlash > 0.02) {
      ctx.save();
      ctx.strokeStyle = `rgba(255, 77, 109, ${l2.disturbanceFlash * 0.65})`;
      ctx.lineWidth = 14;
      ctx.strokeRect(7, 7, WIDTH - 14, HEIGHT - 14);
      ctx.restore();
    }
  }

  function drawLevel2HUD() {
    const l2 = state.level2;
    const activeNode = l2.nodes[l2.selectedNodeIndex];
    const activePigment = PIGMENTS[activeNode.colorIndex];
    const alignedCount = l2.nodes.filter((n) => n.aligned).length;
    const activeThreatCount = l2.predators.filter((p) => p.state === "active").length;
    const warningThreatCount = l2.predators.filter((p) => p.state === "warning").length;
    const isLowTime = l2.timeRemaining <= 15;
    const balancePct = Math.max(0, Math.round((1 - Math.abs(l2.beam.crystalPos)) * 100));

    ctx.save();
    // Top Header Bar: Timer, Completed Targets (0/3), Score, Crystal Balance, Predator Danger
    ctx.fillStyle = "rgba(7, 18, 28, 0.86)";
    ctx.strokeStyle =
      activeThreatCount > 0 || isLowTime ? "#ff5c7a" : "rgba(199, 125, 255, 0.35)";
    ctx.lineWidth = 1.5;
    roundRect(ctx, 18, 12, WIDTH - 36, 54, 12);
    ctx.fill();
    ctx.stroke();

    // Timer
    ctx.fillStyle = "#9fd4cb";
    ctx.font = "bold 10px 'Trebuchet MS', sans-serif";
    ctx.fillText("TIME LEFT", 34, 29);

    ctx.fillStyle = isLowTime
      ? Math.sin(state.time * 8) > 0
        ? "#ff6b6b"
        : "#ffd166"
      : "#eefaf6";
    ctx.font = "bold 20px 'Trebuchet MS', sans-serif";
    ctx.fillText(formatTime(l2.timeRemaining), 34, 52);

    // Completed Targets (0/3)
    ctx.fillStyle = "#9fd4cb";
    ctx.font = "bold 10px 'Trebuchet MS', sans-serif";
    ctx.fillText("TARGETS", 126, 29);

    ctx.fillStyle = alignedCount === 3 ? "#2ef2a2" : "#2ce6ff";
    ctx.font = "bold 18px 'Trebuchet MS', sans-serif";
    ctx.fillText(`${alignedCount}/3`, 126, 51);

    // Score
    ctx.fillStyle = "#9fd4cb";
    ctx.font = "bold 10px 'Trebuchet MS', sans-serif";
    ctx.fillText("SCORE", 198, 29);

    ctx.fillStyle = "#ffd166";
    ctx.font = "bold 18px 'Trebuchet MS', sans-serif";
    ctx.fillText(String(l2.score), 198, 51);

    // Center: Level 2 Title & Selected Node / Pigment
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd166";
    ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
    ctx.fillText(`LEVEL 2: ${LEVEL2_TITLE.toUpperCase()}`, WIDTH * 0.5, 29);

    ctx.fillStyle = activePigment.hex;
    ctx.font = "bold 13px 'Trebuchet MS', sans-serif";
    ctx.fillText(
      `[${activeNode.keyHint}] ${activeNode.label} \u2022 ${activePigment.name}`,
      WIDTH * 0.5,
      50
    );

    // Crystal Balance Indicator
    ctx.textAlign = "right";
    ctx.fillStyle = "#9fd4cb";
    ctx.font = "bold 10px 'Trebuchet MS', sans-serif";
    ctx.fillText("CRYSTAL BALANCE", WIDTH - 208, 29);

    const balanceColors = ["#2ef2a2", "#ffd166", "#ff5c7a"];
    const balanceText =
      l2.beam.dangerLevel === 2
        ? `EDGE RISK (${balancePct}%)`
        : l2.beam.dangerLevel === 1
        ? `DRIFTING (${balancePct}%)`
        : `STEADY (${balancePct}%)`;
    ctx.fillStyle = balanceColors[l2.beam.dangerLevel];
    ctx.font = "bold 13px 'Trebuchet MS', sans-serif";
    ctx.fillText(balanceText, WIDTH - 208, 50);

    // Predator Danger Indicator
    ctx.fillStyle = "#9fd4cb";
    ctx.font = "bold 10px 'Trebuchet MS', sans-serif";
    ctx.fillText("PREDATOR DANGER", WIDTH - 34, 29);

    const threatLabel =
      activeThreatCount > 0
        ? "ACTIVE ATTACK!"
        : warningThreatCount > 0
        ? "EYES STIRRING"
        : "CANOPY CALM";
    ctx.fillStyle =
      activeThreatCount > 0
        ? "#ff5c7a"
        : warningThreatCount > 0
        ? "#ffb703"
        : "#2ef2a2";
    ctx.font = "bold 13px 'Trebuchet MS', sans-serif";
    ctx.fillText(threatLabel, WIDTH - 34, 50);
    ctx.restore();
  }

  // =========================================================================
  // Rendering: Intro, Victory & Lose Overlays
  // =========================================================================
  function drawButton(id, x, y, w, h, label, accentHex, onClick) {
    uiButtons.push({ id, x, y, w, h, onClick });
    const isHovered = state.hoveredButtonId === id;

    ctx.save();
    ctx.fillStyle = isHovered ? accentHex : "rgba(10, 38, 40, 0.94)";
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2;
    ctx.shadowColor = accentHex;
    ctx.shadowBlur = isHovered ? 18 : 8;
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.fillStyle = isHovered ? "#041214" : "#eefaf6";
    ctx.font = `bold ${h <= 34 ? 13 : 15}px 'Trebuchet MS', sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, x + w / 2, y + h / 2 + 1);
    ctx.restore();
  }

  function drawOverlayBackdrop() {
    ctx.save();
    ctx.fillStyle = "rgba(3, 12, 16, 0.72)";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.restore();
  }

  function drawIntroOverlay() {
    drawOverlayBackdrop();

    const cardW = 600;
    const cardH = 362;
    const cardX = (WIDTH - cardW) / 2;
    const cardY = (HEIGHT - cardH) / 2;

    ctx.save();
    ctx.fillStyle = "rgba(6, 24, 28, 0.94)";
    ctx.strokeStyle = "#2ce6ff";
    ctx.lineWidth = 2;
    ctx.shadowColor = "rgba(44, 230, 255, 0.35)";
    ctx.shadowBlur = 24;
    roundRect(ctx, cardX, cardY, cardW, cardH, 18);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd166";
    ctx.font = "bold 13px 'Trebuchet MS', sans-serif";
    ctx.fillText("LEVEL 1", WIDTH / 2, cardY + 36);

    ctx.fillStyle = "#2ef2a2";
    ctx.font = "bold 26px Georgia, serif";
    ctx.fillText(LEVEL_TITLE, WIDTH / 2, cardY + 70);

    ctx.fillStyle = "#cbe7e1";
    ctx.font = "15px 'Trebuchet MS', sans-serif";
    ctx.fillText(
      "Align 5 celestial star-bearing targets within 90 seconds.",
      WIDTH / 2,
      cardY + 110
    );

    const steps = [
      "1. Select the target ring with A (Inner), S (Middle), D (Outer) or Mouse Click.",
      "2. Rotate the ring using Left / Right Arrow keys to point at the star.",
      "3. Press SPACE to shift the ring's pigment to match the star's color.",
    ];
    ctx.textAlign = "left";
    ctx.font = "14px 'Trebuchet MS', sans-serif";
    steps.forEach((line, idx) => {
      ctx.fillStyle = idx === 0 ? "#2ef2a2" : idx === 1 ? "#2ce6ff" : "#c77dff";
      ctx.fillText(line, cardX + 48, cardY + 154 + idx * 31);
    });

    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd166";
    ctx.font = "bold 13px 'Trebuchet MS', sans-serif";
    ctx.fillText("Faster alignments award bonus points!", WIDTH / 2, cardY + 250);

    ctx.fillStyle = state.level1Completed ? "#2ef2a2" : "#9fd4cb";
    ctx.font = "12px 'Trebuchet MS', sans-serif";
    ctx.fillText(
      state.level1Completed
        ? `Level 2 Unlocked: ${LEVEL2_TITLE}`
        : `Level 2 (${LEVEL2_TITLE}) unlocks after completing Level 1.`,
      WIDTH / 2,
      cardY + 274
    );
    ctx.restore();

    if (state.level1Completed) {
      drawButton(
        "start-level-1",
        WIDTH / 2 - 205,
        cardY + 294,
        190,
        46,
        "Start Level 1",
        "#2ef2a2",
        startLevel1
      );
      drawButton(
        "open-level-2",
        WIDTH / 2 + 15,
        cardY + 294,
        190,
        46,
        "Play Level 2",
        "#ffd166",
        enterLevel2
      );
    } else {
      drawButton(
        "start-level-1",
        WIDTH / 2 - 110,
        cardY + 294,
        220,
        46,
        "Start Level 1",
        "#2ef2a2",
        startLevel1
      );
    }
  }

  function drawVictoryOverlay() {
    drawOverlayBackdrop();

    const cardW = 560;
    const cardH = 340;
    const cardX = (WIDTH - cardW) / 2;
    const cardY = (HEIGHT - cardH) / 2;

    ctx.save();
    ctx.fillStyle = "rgba(6, 26, 28, 0.95)";
    ctx.strokeStyle = "#2ef2a2";
    ctx.lineWidth = 2.2;
    ctx.shadowColor = "rgba(46, 242, 162, 0.4)";
    ctx.shadowBlur = 26;
    roundRect(ctx, cardX, cardY, cardW, cardH, 18);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd166";
    ctx.font = "bold 13px 'Trebuchet MS', sans-serif";
    ctx.fillText("LEVEL 1 VICTORY", WIDTH / 2, cardY + 40);

    ctx.fillStyle = "#2ef2a2";
    ctx.font = "bold 28px Georgia, serif";
    ctx.fillText("Stars Calibrated!", WIDTH / 2, cardY + 78);

    ctx.fillStyle = "#cbe7e1";
    ctx.font = "15px 'Trebuchet MS', sans-serif";
    ctx.fillText(
      `All ${TOTAL_TARGETS} star bearings aligned in ${LEVEL_TITLE}.`,
      WIDTH / 2,
      cardY + 114
    );

    ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
    roundRect(ctx, cardX + 54, cardY + 136, cardW - 108, 92, 12);
    ctx.fill();

    ctx.font = "bold 15px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#ffd166";
    ctx.fillText(`Final Score: ${state.score}`, WIDTH / 2, cardY + 166);

    ctx.fillStyle = "#2ce6ff";
    ctx.fillText(`Speed Bonus Earned: +${state.totalSpeedBonus}`, WIDTH / 2, cardY + 192);

    ctx.fillStyle = "#eefaf6";
    ctx.fillText(`Time Remaining: ${formatTime(state.timeRemaining)}`, WIDTH / 2, cardY + 218);

    ctx.fillStyle = "#c77dff";
    ctx.font = "bold 13px 'Trebuchet MS', sans-serif";
    ctx.fillText(`Unlocked: ${LEVEL2_TITLE}`, WIDTH / 2, cardY + 252);
    ctx.restore();

    drawButton(
      "retry-win",
      WIDTH / 2 - 210,
      cardY + 272,
      180,
      44,
      "Retry",
      "#2ce6ff",
      startLevel1
    );

    drawButton(
      "continue-level-2",
      WIDTH / 2 + 10,
      cardY + 272,
      200,
      44,
      "Continue to Level 2",
      "#ffd166",
      enterLevel2
    );
  }

  function drawLoseOverlay() {
    drawOverlayBackdrop();

    const cardW = 520;
    const cardH = 300;
    const cardX = (WIDTH - cardW) / 2;
    const cardY = (HEIGHT - cardH) / 2;

    ctx.save();
    ctx.fillStyle = "rgba(18, 12, 26, 0.95)";
    ctx.strokeStyle = "#ff6b6b";
    ctx.lineWidth = 2.2;
    ctx.shadowColor = "rgba(255, 107, 107, 0.35)";
    ctx.shadowBlur = 24;
    roundRect(ctx, cardX, cardY, cardW, cardH, 18);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.textAlign = "center";
    ctx.fillStyle = "#ff8fa3";
    ctx.font = "bold 13px 'Trebuchet MS', sans-serif";
    ctx.fillText("TIME EXPIRED", WIDTH / 2, cardY + 42);

    ctx.fillStyle = "#ffd166";
    ctx.font = "bold 28px Georgia, serif";
    ctx.fillText("Calibration Incomplete", WIDTH / 2, cardY + 80);

    ctx.fillStyle = "#cbe7e1";
    ctx.font = "15px 'Trebuchet MS', sans-serif";
    ctx.fillText(
      `Targets Aligned: ${state.currentTargetIndex} / ${TOTAL_TARGETS}   \u2022   Score: ${state.score}`,
      WIDTH / 2,
      cardY + 132
    );

    ctx.fillStyle = "#9fd4cb";
    ctx.font = "14px 'Trebuchet MS', sans-serif";
    ctx.fillText(
      "Match the target ring, direction, and pigment before time runs out!",
      WIDTH / 2,
      cardY + 168
    );
    ctx.restore();

    drawButton(
      "retry-lose",
      WIDTH / 2 - 105,
      cardY + 216,
      210,
      46,
      "Retry Level 1",
      "#2ef2a2",
      startLevel1
    );
  }

  function drawLevel2IntroOverlay() {
    drawOverlayBackdrop();

    const cardW = 630;
    const cardH = 370;
    const cardX = (WIDTH - cardW) / 2;
    const cardY = (HEIGHT - cardH) / 2;

    ctx.save();
    ctx.fillStyle = "rgba(12, 16, 32, 0.95)";
    ctx.strokeStyle = "#c77dff";
    ctx.lineWidth = 2.2;
    ctx.shadowColor = "rgba(199, 125, 255, 0.4)";
    ctx.shadowBlur = 24;
    roundRect(ctx, cardX, cardY, cardW, cardH, 18);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd166";
    ctx.font = "bold 13px 'Trebuchet MS', sans-serif";
    ctx.fillText("LEVEL 2 FINALE", WIDTH / 2, cardY + 36);

    ctx.fillStyle = "#c77dff";
    ctx.font = "bold 26px Georgia, serif";
    ctx.fillText(LEVEL2_TITLE, WIDTH / 2, cardY + 70);

    ctx.fillStyle = "#cbe7e1";
    ctx.font = "15px 'Trebuchet MS', sans-serif";
    ctx.fillText(
      "Align all 3 astrolabe nodes within 100 seconds while keeping the crystal centered!",
      WIDTH / 2,
      cardY + 110
    );

    const steps = [
      "1. Select nodes with A (Left), S (Center), D (Right) or Mouse Click.",
      "2. Rotate with Left / Right Arrows & press SPACE to match each star's pigment.",
      "3. Keep the beam balanced: if the crystal falls off either edge, you lose!",
      "4. Watch the vines for glowing predator eyes that disturb alignment & balance.",
    ];
    ctx.textAlign = "left";
    ctx.font = "13.5px 'Trebuchet MS', sans-serif";
    steps.forEach((line, idx) => {
      ctx.fillStyle =
        idx === 0 ? "#2ef2a2" : idx === 1 ? "#2ce6ff" : idx === 2 ? "#ffd166" : "#ff6b6b";
      ctx.fillText(line, cardX + 42, cardY + 152 + idx * 30);
    });
    ctx.restore();

    drawButton(
      "start-level-2",
      WIDTH / 2 - 205,
      cardY + 296,
      195,
      46,
      "Start Level 2",
      "#2ef2a2",
      startLevel2
    );

    drawButton(
      "back-to-l1-intro",
      WIDTH / 2 + 15,
      cardY + 296,
      190,
      46,
      "Back to Level 1",
      "#2ce6ff",
      () => {
        state.phase = "intro";
      }
    );
  }

  function drawLevel2VictoryOverlay() {
    drawOverlayBackdrop();
    const l2 = state.level2;

    const cardW = 580;
    const cardH = 345;
    const cardX = (WIDTH - cardW) / 2;
    const cardY = (HEIGHT - cardH) / 2;

    ctx.save();
    ctx.fillStyle = "rgba(8, 22, 32, 0.96)";
    ctx.strokeStyle = "#ffd166";
    ctx.lineWidth = 2.4;
    ctx.shadowColor = "rgba(255, 209, 102, 0.45)";
    ctx.shadowBlur = 28;
    roundRect(ctx, cardX, cardY, cardW, cardH, 18);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.textAlign = "center";
    ctx.fillStyle = "#2ef2a2";
    ctx.font = "bold 13px 'Trebuchet MS', sans-serif";
    ctx.fillText("CELESTIAL FINALE COMPLETE", WIDTH / 2, cardY + 40);

    ctx.fillStyle = "#ffd166";
    ctx.font = "bold 28px Georgia, serif";
    ctx.fillText("Dawn of the Astrolabe!", WIDTH / 2, cardY + 78);

    ctx.fillStyle = "#cbe7e1";
    ctx.font = "15px 'Trebuchet MS', sans-serif";
    ctx.fillText(
      `All 3 nodes aligned in ${LEVEL2_TITLE}!`,
      WIDTH / 2,
      cardY + 114
    );

    ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
    roundRect(ctx, cardX + 54, cardY + 136, cardW - 108, 96, 12);
    ctx.fill();

    ctx.font = "bold 15px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#ffd166";
    ctx.fillText(
      `Final Score: ${l2.score} (Includes +${LEVEL2_COMPLETION_BONUS} Finale Bonus)`,
      WIDTH / 2,
      cardY + 166
    );

    ctx.fillStyle = "#2ce6ff";
    ctx.fillText(`Time Remaining: ${formatTime(l2.timeRemaining)}`, WIDTH / 2, cardY + 194);

    ctx.fillStyle = "#c77dff";
    ctx.fillText(
      `Predator Disturbances Survived: ${l2.collisionCount}`,
      WIDTH / 2,
      cardY + 220
    );
    ctx.restore();

    drawButton(
      "play-again-l2",
      WIDTH / 2 - 205,
      cardY + 268,
      190,
      46,
      "Play Again",
      "#2ef2a2",
      startLevel2
    );

    drawButton(
      "retry-l2-win",
      WIDTH / 2 + 15,
      cardY + 268,
      190,
      46,
      "Retry",
      "#2ce6ff",
      startLevel2
    );
  }

  function drawLevel2LoseOverlay() {
    drawOverlayBackdrop();
    const l2 = state.level2;
    const alignedCount = l2.nodes.filter((n) => n.aligned).length;

    const cardW = 540;
    const cardH = 315;
    const cardX = (WIDTH - cardW) / 2;
    const cardY = (HEIGHT - cardH) / 2;

    ctx.save();
    ctx.fillStyle = "rgba(22, 11, 24, 0.96)";
    ctx.strokeStyle = "#ff5c7a";
    ctx.lineWidth = 2.4;
    ctx.shadowColor = "rgba(255, 92, 122, 0.4)";
    ctx.shadowBlur = 24;
    roundRect(ctx, cardX, cardY, cardW, cardH, 18);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.textAlign = "center";
    ctx.fillStyle = "#ff8fa3";
    ctx.font = "bold 13px 'Trebuchet MS', sans-serif";
    ctx.fillText(
      l2.loseReason === "crystal" ? "CRYSTAL LOST" : "TIME EXPIRED",
      WIDTH / 2,
      cardY + 42
    );

    ctx.fillStyle = "#ffd166";
    ctx.font = "bold 28px Georgia, serif";
    ctx.fillText(
      l2.loseReason === "crystal"
        ? "Crystal Fell Off the Beam!"
        : "Dawn Calibration Incomplete",
      WIDTH / 2,
      cardY + 82
    );

    ctx.fillStyle = "#cbe7e1";
    ctx.font = "15px 'Trebuchet MS', sans-serif";
    ctx.fillText(
      `Nodes Aligned: ${alignedCount} / 3   \u2022   Score: ${l2.score}`,
      WIDTH / 2,
      cardY + 132
    );

    ctx.fillStyle = "#9fd4cb";
    ctx.font = "14px 'Trebuchet MS', sans-serif";
    ctx.fillText(
      l2.loseReason === "crystal"
        ? "Balance all 3 astrolabe nodes to keep the crystal near the center."
        : "Align all 3 nodes with their star directions and pigments before 100s runs out!",
      WIDTH / 2,
      cardY + 170
    );
    ctx.restore();

    drawButton(
      "retry-l2-lose",
      WIDTH / 2 - 205,
      cardY + 226,
      190,
      46,
      "Retry",
      "#2ef2a2",
      startLevel2
    );

    drawButton(
      "play-again-l2-lose",
      WIDTH / 2 + 15,
      cardY + 226,
      190,
      46,
      "Play Again",
      "#ffd166",
      enterLevel2
    );
  }

  function roundRect(context, x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.lineTo(x + w - r, y);
    context.quadraticCurveTo(x + w, y, x + w, y + r);
    context.lineTo(x + w, y + h - r);
    context.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    context.lineTo(x + r, y + h);
    context.quadraticCurveTo(x, y + h, x, y + h - r);
    context.lineTo(x, y + r);
    context.quadraticCurveTo(x, y, x + r, y);
    context.closePath();
  }

  // =========================================================================
  // Main Animation Loop
  // =========================================================================
  let lastTimestamp = 0;

  function render() {
    uiButtons = [];

    if (
      state.phase === "level2-intro" ||
      state.phase === "level2" ||
      state.phase === "level2-won" ||
      state.phase === "level2-lost"
    ) {
      drawBackground(true);
      drawJungleEnvironment(true);
      drawLevel2Connections();
      drawLevel2Nodes();
      drawCrystalBalancingBeam();
      drawCamouflagePredators();
      drawBurstAndPopups();

      if (state.phase === "level2") {
        drawLevel2HUD();
      } else if (state.phase === "level2-intro") {
        drawLevel2IntroOverlay();
      } else if (state.phase === "level2-won") {
        drawLevel2HUD();
        drawLevel2VictoryOverlay();
      } else if (state.phase === "level2-lost") {
        drawLevel2HUD();
        drawLevel2LoseOverlay();
      }
      return;
    }

    drawBackground(false);
    drawJungleEnvironment(false);

    if (state.phase === "playing") {
      drawTargetStarBearing();
    }

    drawAstrolabe();
    drawBurstAndPopups();

    if (state.phase === "playing") {
      drawTopBarHUD();
      drawSideHUD();
    } else if (state.phase === "intro") {
      drawIntroOverlay();
    } else if (state.phase === "won") {
      drawTopBarHUD();
      drawVictoryOverlay();
    } else if (state.phase === "lost") {
      drawTopBarHUD();
      drawLoseOverlay();
    }
  }

  function gameLoop(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
    lastTimestamp = timestamp;

    update(dt);
    render();
    requestAnimationFrame(gameLoop);
  }

  requestAnimationFrame(gameLoop);
})();
