// ── Configuration Constants ──────────────────────────────────────────────────

const PLAYER_WIDTH = 20;
const PLAYER_HEIGHT = 40;
const PLAYER_START = { x: 100, y: 300 };
const PLAYER_COLOR = { flying: 0x00ff00, falling: 0x0000ff };
const PLAYER_MAX_HP = 100;
const FALL_DAMAGE = [
    { minSpeed: 4.5, damage: 20 },
    { minSpeed: 3.5, damage: 10 },
];

const PLATFORM_CONFIG = { x: 400, y: 500, width: 200, height: 32, color: 0x00ff00 };

const PHYSICS = {
    flightPower: 0.02,
    sideMovePower: 0.025,
    rotationSpeed: 0.015,
    frictionAir: 0.015,
    density: 0.01,
    baseGravity: 0.3,
    maxGravity: 1.0,
    fallGravityRate: 0.0025,
    straightenSpeed: 0.03,  // jak szybko A/D prostuje gracza (rad/frame)
};

const WORLD = { width: 800, height: 600 };

const WIND = {
    maxStrength: 0.00005,   // maksymalna siła wiatru (moment obrotowy)
    minHoldTime: 2000,     // minimalny czas trzymania kierunku (ms)
    maxHoldTime: 6000,     // maksymalny czas trzymania kierunku (ms)
    maxChangeRate: 0.05,   // jak szybko wiatr przechodzi do nowej wartości (0-1, per frame)
};

const UI_STYLE = {
    font: '16px monospace',
    fill: '#ffffff',
    stroke: '#000000',
    strokeThickness: 3,
};

// ── Scene ────────────────────────────────────────────────────────────────────

class Example extends Phaser.Scene {
    constructor() {
        super({ key: 'Example' });
        this.player = null;
        this.platform = null;
        this.cursors = null;
        this.keys = {};
        this.worldBottom = null;
        this.isFlying = true;
        this.isFalling = true;
        this.fallTime = 0;
        this.hp = PLAYER_MAX_HP;

        // Wind state
        this.windStrength = 0;      // current wind torque (signed: - = left, + = right)
        this.windTarget = 0;        // target wind strength we're interpolating towards
        this.windTimer = 0;         // time remaining before next wind change (ms)
        this.windHoldDuration = 0;  // total duration of current wind phase (for UI)

        // UI text references
        this.hpText = null;
        this.fallSpeedText = null;
        this.tiltText = null;
        this.windText = null;
    }

    // ── Lifecycle ────────────────────────────────────────────────────────────

    preload() {
        // Load assets here when available
        // this.load.image('player', 'assets/player.png');
        // this.load.image('platform', 'assets/platform.png');
    }

    create() {
        this.matter.world.setBounds(0, 0, WORLD.width, WORLD.height);
        this.worldBottom = this.matter.world.walls.bottom;

        this.player = this.createBody(
            PLAYER_START.x, PLAYER_START.y,
            PLAYER_WIDTH, PLAYER_HEIGHT,
            0xff0000,
            { frictionAir: PHYSICS.frictionAir, density: PHYSICS.density }
        );

        // Red dot at the top of the player to indicate "up"
        const dotRadius = 4;
        const playerGraphic = this.player.gameObject;
        const dot = this.add.circle(0, -PLAYER_HEIGHT / 2 + dotRadius + 2, dotRadius, 0xff0000);
        const container = this.add.container(PLAYER_START.x, PLAYER_START.y, [playerGraphic, dot]);
        // Re-center the rectangle inside the container
        playerGraphic.setPosition(0, 0);
        this.player.gameObject = container;

        this.platform = this.createBody(
            PLATFORM_CONFIG.x, PLATFORM_CONFIG.y,
            PLATFORM_CONFIG.width, PLATFORM_CONFIG.height,
            PLATFORM_CONFIG.color,
            { isStatic: true }
        );

        this.cursors = this.input.keyboard.createCursorKeys();
        this.keys = {
            rotateLeft: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
            rotateRight: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D),
        };

        this.registerCollisions();
        this.createUI();
        this.rollNewWind();
    }

    update() {
        this.syncGraphics(this.player);
        this.syncGraphics(this.platform);

        this.handleThrust();
        this.handleSideMovement();
        this.handleRotation();
        this.handleWind();
        this.handleFallingGravity();
        this.updateUI();
    }

    // ── Factory ──────────────────────────────────────────────────────────────

    /**
     * Creates a Matter body with an attached Phaser graphic.
     */
    createBody(x, y, width, height, color, physicsOptions = {}) {
        const body = this.matter.add.rectangle(x, y, width, height, physicsOptions);
        const graphic = this.add.rectangle(x, y, width, height, color).setOrigin(0.5, 0.5);
        body.gameObject = graphic;
        graphic.body = body;
        return body;
    }

    // ── Collision ────────────────────────────────────────────────────────────

    registerCollisions() {
        const landingBodies = [this.worldBottom, this.platform];

        this.matter.world.on('collisionstart', (event) => {
            event.pairs.forEach(({ bodyA, bodyB }) => {
                const collidesWithLanding = landingBodies.some(
                    target => (bodyA === this.player && bodyB === target) ||
                        (bodyB === this.player && bodyA === target)
                );

                if (collidesWithLanding) {
                    this.applyFallDamage();
                    this.isFlying = false;
                    this.isFalling = false;
                }
            });
        });
    }

    /**
     * Checks fall speed at landing and subtracts HP if above damage thresholds.
     */
    applyFallDamage() {
        const fallSpeed = Math.max(0, this.player.velocity.y);
        for (const { minSpeed, damage } of FALL_DAMAGE) {
            if (fallSpeed >= minSpeed) {
                this.hp = Math.max(0, this.hp - damage);
                break; // highest threshold matched first
            }
        }
    }

    // ── Input Handlers ───────────────────────────────────────────────────────

    handleThrust() {
        if (this.cursors.space.isDown || this.cursors.up.isDown) {
            this.applyForceToPlayer(0, -PHYSICS.flightPower);
            this.isFlying = true;
        }
    }

    handleSideMovement() {
        if (!this.isFlying) return;

        if (this.cursors.left.isDown) {
            this.applyForceToPlayer(-PHYSICS.sideMovePower, 0);
        } else if (this.cursors.right.isDown) {
            this.applyForceToPlayer(PHYSICS.sideMovePower, 0);
        }
    }

    handleRotation() {
        if (!this.isFlying) return;

        if (this.keys.rotateLeft.isDown) {
            this.matter.body.setAngle(this.player, this.player.angle - PHYSICS.rotationSpeed);
        }
        if (this.keys.rotateRight.isDown) {
            this.matter.body.setAngle(this.player, this.player.angle + PHYSICS.rotationSpeed);
        }
    }

    // ── Wind ─────────────────────────────────────────────────────────────────

    /**
     * Picks a new random wind target and hold duration.
     */
    rollNewWind() {
        // Random target between -maxStrength and +maxStrength
        this.windTarget = (Math.random() * 2 - 1) * WIND.maxStrength;
        // Random hold time within configured bounds
        this.windHoldDuration = WIND.minHoldTime +
            Math.random() * (WIND.maxHoldTime - WIND.minHoldTime);
        this.windTimer = this.windHoldDuration;
    }

    /**
     * Smoothly interpolates wind towards target, applies torque, and manages phase transitions.
     */
    handleWind() {
        // Smoothly lerp current strength towards target
        this.windStrength += (this.windTarget - this.windStrength) * WIND.maxChangeRate;

        if (!this.isFlying) return;

        // Apply angular torque
        this.matter.body.setAngularVelocity(
            this.player,
            this.player.angularVelocity + this.windStrength
        );

        // Count down and roll new wind when expired
        this.windTimer -= this.game.loop.delta;
        if (this.windTimer <= 0) {
            this.rollNewWind();
        }
    }

    // ── Gravity / Falling ────────────────────────────────────────────────────

    handleFallingGravity() {
        const playerRect = this.player.gameObject.list
            ? this.player.gameObject.list[0]  // container → first child is the rect
            : this.player.gameObject;

        if (this.isFalling) {
            playerRect.setFillStyle(PLAYER_COLOR.falling);
            this.fallTime += this.game.loop.delta;
            const extraGravity = Math.min(
                PHYSICS.baseGravity + this.fallTime * PHYSICS.fallGravityRate,
                PHYSICS.maxGravity
            );
            this.matter.world.engine.gravity.y = extraGravity;
        } else {
            playerRect.setFillStyle(PLAYER_COLOR.flying);
            this.fallTime = 0;
            this.matter.world.engine.gravity.y = PHYSICS.baseGravity;
        }
    }

    // ── UI ───────────────────────────────────────────────────────────────────

    createUI() {
        this.hpText = this.add.text(10, 10, '', UI_STYLE).setDepth(100);
        this.fallSpeedText = this.add.text(10, 32, '', UI_STYLE).setDepth(100);
        this.tiltText = this.add.text(10, 54, '', UI_STYLE).setDepth(100);
        this.windText = this.add.text(10, 76, '', UI_STYLE).setDepth(100);
    }

    updateUI() {
        const vy = this.player.velocity.y;
        const fallSpeed = Math.max(0, vy); // only downward velocity counts

        // Convert radians to degrees, normalize to 0-360, then map to 0-180
        let angleDeg = Math.abs(this.player.angle * (180 / Math.PI)) % 360;
        if (angleDeg > 180) angleDeg = 360 - angleDeg;

        // Wind direction arrow
        const windDir = this.windStrength < -0.0001 ? '← ' :
            this.windStrength > 0.0001 ? '→ ' : '- ';
        const windPct = Math.round((Math.abs(this.windStrength) / WIND.maxStrength) * 100);

        this.hpText.setText(`HP: ${this.hp} / ${PLAYER_MAX_HP}`);
        this.fallSpeedText.setText(`Fall speed: ${fallSpeed.toFixed(2)}`);
        this.tiltText.setText(`Tilt: ${angleDeg.toFixed(1)}°`);
        this.windText.setText(`Wind: ${windDir}${windPct}%`);
    }

    // ── Helpers ──────────────────────────────────────────────────────────────

    /**
     * Applies a force to the player body at its current position.
     */
    applyForceToPlayer(forceX, forceY) {
        this.matter.body.applyForce(
            this.player,
            { x: this.player.position.x, y: this.player.position.y },
            { x: forceX, y: forceY }
        );
    }

    /**
     * Synchronises a body's attached graphic with the physics position/rotation.
     */
    syncGraphics(body) {
        if (body?.gameObject) {
            body.gameObject.setPosition(body.position.x, body.position.y);
            body.gameObject.setRotation(body.angle);
        }
    }
}

// ── Game bootstrap ───────────────────────────────────────────────────────────

const config = {
    type: Phaser.WEBGL,
    width: WORLD.width,
    height: WORLD.height,
    parent: 'phaser-example',
    pixelArt: true,
    physics: {
        default: 'matter',
        matter: {
            gravity: { y: 0.1 },
            debug: true,
        },
    },
    scene: Example,
};

const game = new Phaser.Game(config);
