class Example extends Phaser.Scene {
    constructor() {
        super();
        // Wartości początkowe
        this.bazowaMoc = 100;     // Podstawa paska01 (min 100)
        this.pasek01 = 100;       // Całkowita moc (pasek01)
        this.pasek02 = 0;         // Zmęczenie (pasek02, zakres 0 - 100)

        // Parametry przyrostu i spadku (na sekundę)
        this.przyrostPasek02 = 40; // Przyrost zmęczenia na sekundę trzymania SPACE
        this.spadekPasek02 = 25;   // Spadek zmęczenia na sekundę puszczenia SPACE

        // Parametry dla paska01 (moc)
        this.przyrostMocPodstawowy = 4; // Powolny przyrost mocy na sekundę trzymania SPACE
        this.spadekMocPodstawowa = 15;  // Spadek mocy podstawowej do 100 przy braku SPACE
        this.maxMocPodstawowa = 140;    // Poziom, do którego spłaszcza się przyrost mocy podstawowej
    }

    create() {
        // Nasłuchiwanie klawisza SPACE
        this.spaceKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);

        // Tło i wypełnienie paska 01 (Moc)
        this.bar01Bg = this.add.rectangle(50, 50, 300, 30, 0x444444).setOrigin(0, 0.5);
        this.bar01Fill = this.add.rectangle(50, 50, 300, 30, 0x00ff88).setOrigin(0, 0.5);

        // Etykieta i cyfry dla paska 01
        this.textPasek01 = this.add.text(50, 20, 'Pasek 01 (Moc): 100', {
            fontSize: '18px',
            color: '#ffffff',
            fontStyle: 'bold'
        });
        this.numPasek01 = this.add.text(200, 50, '100.0', {
            fontSize: '16px',
            color: '#000000',
            fontStyle: 'bold'
        }).setOrigin(0.5);

        // Tło i wypełnienie paska 02 (Zmęczenie)
        this.bar02Bg = this.add.rectangle(50, 130, 300, 30, 0x444444).setOrigin(0, 0.5);
        this.bar02Fill = this.add.rectangle(50, 130, 0, 30, 0xff3344).setOrigin(0, 0.5);

        // Etykieta i cyfry dla paska 02
        this.textPasek02 = this.add.text(50, 100, 'Pasek 02 (Zmęczenie): 0', {
            fontSize: '18px',
            color: '#ffffff',
            fontStyle: 'bold'
        });
        this.numPasek02 = this.add.text(200, 130, '0.0', {
            fontSize: '18px',
            color: '#ffffff',
            fontStyle: 'bold'
        }).setOrigin(0.5);

        // Instrukcja dla gracza
        this.add.text(50, 190, 'Przytrzymaj SPACE: pasek02 rośnie, pasek01 rośnie (nieliniowo).\nPuść SPACE: moc i zmęczenie opadają.', {
            fontSize: '14px',
            color: '#cccccc'
        });
    }

    update(time, delta) {
        // Przelicznik delta z milisekund na sekundy
        const dt = delta / 1000;

        if (this.spaceKey.isDown) {
            // Przyrost występuje tylko wtedy, gdy zmęczenie (pasek02) nie osiągnęło jeszcze 100 punktów
            if (this.pasek02 < 100) {
                // 1. Wzrost paska 02 (Zmęczenie) z ograniczeniem do 100
                this.pasek02 = Math.min(100, this.pasek02 + this.przyrostPasek02 * dt);

                // 2. Nieliniowy przyrost mocy podstawowej (spłaszczający się w miarę wzrostu)
                const dystansDoMax = Math.max(0, this.maxMocPodstawowa - this.bazowaMoc);
                this.bazowaMoc += (dystansDoMax * 0.15 + this.przyrostMocPodstawowy) * dt;
            }
            // Gdy pasek02 osiągnie 100 punktów, zatrzymuje się dalszy wzrost obu pasków
        } else {
            // Spadek obu pasków gdy SPACE nie jest wciśnięty
            this.pasek02 = Math.max(0, this.pasek02 - this.spadekPasek02 * dt);

            // Nieliniowy, płynny spadek mocy podstawowej (proporcjonalny do nadwyżki powyżej 100)
            const nadwyzkaMocy = this.bazowaMoc - 100;
            this.bazowaMoc = Math.max(100, this.bazowaMoc - nadwyzkaMocy * 0.5 * dt);
        }

        // 3. Wpływ zmęczenia (pasek02) na moc (pasek01):
        // Wymaganie:
        // - pasek02 = 0   => bonus = 0  (pasek01 = 100)
        // - pasek02 = 50  => bonus = 5  (pasek01 = 105)
        // - pasek02 = 100 => bonus = 20 (pasek01 = 120)
        // Wykorzystujemy funkcję kwadratową: bonus = 20 * (pasek02 / 100)^2
        const bonusZeZmeczenia = 2 * Math.pow(this.pasek02 / 100, 2);

        // Całkowita wartość paska 01
        this.pasek01 = this.bazowaMoc + bonusZeZmeczenia;

        // Aktualizacja wyświetlanych wartości tekstowych (cyfr)
        this.numPasek01.setText(this.pasek01.toFixed(1));
        this.numPasek02.setText(this.pasek02.toFixed(1));
        this.textPasek01.setText(`Pasek 01 (Moc): ${this.pasek01.toFixed(1)}`);
        this.textPasek02.setText(`Pasek 02 (Zmęczenie): ${this.pasek02.toFixed(1)}`);

        // Aktualizacja wizualnej szerokości pasków
        // Pasek 02: 0..100 -> 0..300px
        const szerokosc02 = (this.pasek02 / 100) * 300;
        this.bar02Fill.setSize(szerokosc02, 30);

        // Pasek 01: 100 bazowe -> 300px
        const szerokosc01 = Math.min(500, (this.pasek01 / 100) * 300);
        this.bar01Fill.setSize(szerokosc01, 30);
    }
}

const config = {
    type: Phaser.AUTO,
    width: 800,
    height: 600,
    backgroundColor: '#2d2d2d',
    parent: 'game-container',
    scene: Example
};

const game = new Phaser.Game(config);
