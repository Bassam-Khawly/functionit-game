import { WorldSnapshot } from './types';

export interface TrainingLesson {
  step: number;
  title: string;
  goalText: string;
  hintText: string;
  exampleCode: string;
  starterCode: string;
  isCompleted: (snap: WorldSnapshot) => boolean;
}

export const TRAINING_LESSONS: TrainingLesson[] = [
  {
    step: 1,
    title: 'Move with Coordinates',
    goalText: 'Move Bassam 3 tiles right onto the golden tile using player.x and move(dx, dy).',
    hintText:
      'Use move(3, 0); or walk("right", 3); — print Bassam’s position with cout << player.x << "," << player.y;',
    starterCode: `cout << "Bassam starts at " << player.x << "," << player.y;\nmove(3, 0);`,
    exampleCode: `cout << "Start: " << player.x << "," << player.y;\nmove(3, 0);`,
    isCompleted: (snap) => snap.map.tiles[snap.hero.y]?.[snap.hero.x] === 'goal',
  },
  {
    step: 2,
    title: 'Melee Sword Strike',
    goalText: 'Swing a sword at the adjacent dummy using attack("sword", enemy[0]);',
    hintText:
      'attack() is strictly for melee weapons like "sword", "iron_sword", or "fire_sword".',
    starterCode: `string blade = "sword";\nattack(blade, enemy[0]);`,
    exampleCode: `string blade = "fire_sword";\nattack(blade, enemy[0]);`,
    isCompleted: (snap) => snap.enemies.every((e) => !e.alive),
  },
  {
    step: 3,
    title: 'Ranged Bow Shot',
    goalText: 'Defeat the distant dummy using shoot("arrow", enemy[0]);',
    hintText:
      'shoot() is strictly for ranged weapons — bows ("arrow", "fire_arrow") and guns.',
    starterCode: `string bow = "arrow";\nshoot(bow, enemy[0]);`,
    exampleCode: `string bow = "fire_arrow";\nshoot(bow, enemy[0]);`,
    isCompleted: (snap) => snap.enemies.every((e) => !e.alive),
  },
  {
    step: 4,
    title: 'Open Chests & Fire Guns',
    goalText: 'Move onto the golden chest to claim "pistol", then fire it at enemy[0].',
    hintText:
      'Chests inside every wave unlock guns for that run. Check unlocks anytime with hasWeapon("pistol").',
    starterCode: `move(2, 0);\nif (hasWeapon("pistol")) {\n  shoot("pistol", enemy[0]);\n}`,
    exampleCode: `move(2, 0);\nstring gun = "pistol";\nshoot(gun, enemy[0]);`,
    isCompleted: (snap) => snap.enemies.every((e) => !e.alive),
  },
  {
    step: 5,
    title: 'Distance: Move or Shoot',
    goalText: 'If an enemy is closer than 2 tiles, dodge away with moveAway(); otherwise shoot it.',
    hintText:
      'Check enemy[i].distance < 2 or distance(enemy[i]) < 2. Use moveAway(enemy[i], 2); or move(-2, 0); to step back!',
    starterCode: `for (int i = 0; i < enemies.size(); i++) {\n  if (enemy[i].distance < 2) {\n    moveAway(enemy[i], 2);\n  } else {\n    shoot("fire_arrow", enemy[i]);\n  }\n}`,
    exampleCode: `for (int i = 0; i < enemies.size(); i++) {\n  float d = distance(enemy[i]);\n  cout << enemy[i] << " dist=" << d;\n  if (d < 2) {\n    moveAway(enemy[i], 2);\n    shoot("fire_arrow", enemy[i]);\n  } else {\n    shoot("fire_arrow", enemy[i]);\n  }\n}`,
    isCompleted: (snap) =>
      snap.hero.x <= 5 && snap.enemies.some((e) => !e.alive),
  },
  {
    step: 6,
    title: 'Clear a Group with Loops',
    goalText: 'Defeat all 3 dummies in one turn using a for loop over enemy[i].',
    hintText:
      'Loop i from 0 while i < enemies.size(), check enemy[i].alive, then shoot("fire_arrow", enemy[i]);',
    starterCode: `const string ammo = "fire_arrow";\nfor (int i = 0; i < enemies.size(); i++) {\n  if (enemy[i].alive) {\n    shoot(ammo, enemy[i]);\n  }\n}`,
    exampleCode: `const string ammo = "fire_arrow";\nfor (int i = 0; i < enemies.size(); i++) {\n  if (enemy[i].alive) {\n    shoot(ammo, enemy[i]);\n  }\n}`,
    isCompleted: (snap) => snap.enemies.every((e) => !e.alive),
  },
  {
    step: 7,
    title: 'Heal & Build a Smart Function',
    goalText: 'Heal Bassam above 80 HP, then clear both targets using your own smartFight() function.',
    hintText:
      'Combine if (player.hp < 80) heal(); with void smartFight(gun w, target e) using distance(e) < 2 and nearestEnemy().',
    starterCode: `void smartFight(gun w, target e) {\n  if (distance(e) < 2) {\n    moveAway(e, 2);\n  }\n  shoot(w, e);\n}\n\nif (player.hp < 80) {\n  heal();\n}\nfor (int i = 0; i < enemies.size(); i++) {\n  if (enemy[i].alive) smartFight("fire_arrow", enemy[i]);\n}`,
    exampleCode: `void smartFight(gun w, target e) {\n  if (e.distance < 2) {\n    move(e.x > player.x ? -2 : 2, 0);\n  }\n  shoot(w, e);\n}\n\nif (player.hp < 80) heal();\nfor (int i = 0; i < enemies.size(); i++) {\n  if (enemy[i].alive) smartFight("fire_arrow", enemy[i]);\n}`,
    isCompleted: (snap) => snap.enemies.every((e) => !e.alive) && snap.hero.hp >= 80,
  },
];
