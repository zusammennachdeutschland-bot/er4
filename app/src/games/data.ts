export type Lang = 'en' | 'ar';
export type Tr = { de: string; en: string; ar: string };

export const LINES: Record<string, Tr & { who: 'Anna' | 'Ben' }> = {
    d1: { who: 'Anna', de: 'Hallo! Ich heiße Anna. Und du?', en: 'Hi! My name is Anna. And you?', ar: 'مرحبًا! اسمي آنا. وأنت؟' },
    d2: { who: 'Ben', de: 'Hallo Anna! Ich heiße Ben.', en: 'Hi Anna! My name is Ben.', ar: 'مرحبًا يا آنا! اسمي بن.' },
    d3: { who: 'Anna', de: "Wie geht's?", en: 'How are you?', ar: 'كيف حالك؟' },
    d4: { who: 'Ben', de: 'Gut, danke! Und dir?', en: 'Good, thanks! And you?', ar: 'بخير، شكرًا! وأنت؟' },
    d5: { who: 'Anna', de: 'Auch gut, danke.', en: 'Also good, thanks.', ar: 'وأنا بخير أيضًا، شكرًا.' },
    d6: { who: 'Anna', de: 'Tschüss, Ben!', en: 'Bye, Ben!', ar: 'مع السلامة يا بن!' },
    d7: { who: 'Ben', de: 'Tschüss, Anna!', en: 'Bye, Anna!', ar: 'مع السلامة يا آنا!' },
};
export const LINES2: Record<string, Tr & { who: 'Anna' | 'Ben' }> = {
    n1: { who: 'Anna', de: 'Hallo Ben! Wie alt bist du?', en: 'Hi Ben! How old are you?', ar: 'مرحبًا يا بن! كام عمرك؟' },
    n2: { who: 'Ben', de: 'Ich bin neun Jahre alt. Und du?', en: 'I am nine years old. And you?', ar: 'عمري تسع سنين. وأنتِ؟' },
    n3: { who: 'Anna', de: 'Ich bin zehn Jahre alt.', en: 'I am ten years old.', ar: 'عمري عشر سنين.' },
    n4: { who: 'Ben', de: 'Wir zählen! Eins, zwei, drei, vier, fünf.', en: "Let's count! One, two, three, four, five.", ar: 'يلا نعد! واحد، اتنين، تلاتة، أربعة، خمسة.' },
    n5: { who: 'Anna', de: 'Sechs, sieben, acht, neun, zehn!', en: 'Six, seven, eight, nine, ten!', ar: 'ستة، سبعة، تمانية، تسعة، عشرة!' },
    n6: { who: 'Ben', de: 'Super! Tschüss, Anna!', en: 'Great! Bye, Anna!', ar: 'رائع! مع السلامة يا آنا!' },
};
export const LINES3: Record<string, Tr & { who: 'Anna' | 'Ben' }> = {
    h1: { who: 'Anna', de: 'Woher kommst du, Ben?', en: 'Where are you from, Ben?', ar: 'إنت منين يا بن؟' },
    h2: { who: 'Ben', de: 'Ich komme aus Ägypten. Und du?', en: 'I come from Egypt. And you?', ar: 'أنا جاي من مصر. وأنتِ؟' },
    h3: { who: 'Anna', de: 'Ich komme aus Deutschland.', en: 'I come from Germany.', ar: 'أنا جاية من ألمانيا.' },
    h4: { who: 'Ben', de: 'Wo wohnst du?', en: 'Where do you live?', ar: 'بتسكني فين؟' },
    h5: { who: 'Anna', de: 'Ich wohne in Berlin. Und du?', en: 'I live in Berlin. And you?', ar: 'أنا ساكنة في برلين. وأنت؟' },
    h6: { who: 'Ben', de: 'Ich wohne in Kairo.', en: 'I live in Cairo.', ar: 'أنا ساكن في القاهرة.' },
    h7: { who: 'Anna', de: 'Schön! Bis bald, Ben!', en: 'Nice! See you soon, Ben!', ar: 'جميل! نشوفك قريب يا بن!' },
    f1: { who: 'Anna', de: 'Das ist ein Ball.', en: 'This is a ball.', ar: 'ده كورة.' },
    f2: { who: 'Ben', de: 'Welche Farbe hat der Ball?', en: 'What color is the ball?', ar: 'الكورة لونها إيه؟' },
    f3: { who: 'Anna', de: 'Der Ball ist rot.', en: 'The ball is red.', ar: 'الكورة حمرا.' },
    f4: { who: 'Ben', de: 'Und der Himmel?', en: 'And the sky?', ar: 'والسما؟' },
    f5: { who: 'Anna', de: 'Der Himmel ist blau.', en: 'The sky is blue.', ar: 'السما زرقا.' },
    f6: { who: 'Ben', de: 'Und das Gras?', en: 'And the grass?', ar: 'والعشب؟' },
    f7: { who: 'Anna', de: 'Das Gras ist grün.', en: 'The grass is green.', ar: 'العشب أخضر.' },
};
Object.assign(LINES, LINES2, LINES3);
export const DIALOGUE = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7'];

export const WORDS: Record<string, Tr> = {
    w_hallo: { de: 'Hallo', en: 'Hello / Hi', ar: 'مرحبًا' },
    w_morgen: { de: 'Guten Morgen', en: 'Good morning', ar: 'صباح الخير' },
    w_tag: { de: 'Guten Tag', en: 'Good day', ar: 'نهارك سعيد' },
    w_abend: { de: 'Guten Abend', en: 'Good evening', ar: 'مساء الخير' },
    w_tschuess: { de: 'Tschüss', en: 'Bye', ar: 'مع السلامة' },
    w_danke: { de: 'Danke', en: 'Thanks', ar: 'شكرًا' },
    w_gut: { de: 'Gut', en: 'Good', ar: 'جيد' },
    w_heisse: { de: 'Ich heiße …', en: 'My name is …', ar: 'اسمي …' },
    w_wiegehts: { de: "Wie geht's?", en: 'How are you?', ar: 'كيف حالك؟' },
    w_unddu: { de: 'Und du?', en: 'And you?', ar: 'وأنت؟' },
};
export const WORD_ORDER = ['w_hallo', 'w_morgen', 'w_tag', 'w_abend', 'w_tschuess', 'w_danke', 'w_gut', 'w_heisse', 'w_wiegehts', 'w_unddu'];
export const MATCH_IDS = ['w_hallo', 'w_morgen', 'w_abend', 'w_tschuess', 'w_danke', 'w_gut'];

export const WORDS2: Record<string, Tr> = {
    num_eins: { de: 'eins', en: '1', ar: '١' }, num_zwei: { de: 'zwei', en: '2', ar: '٢' }, num_drei: { de: 'drei', en: '3', ar: '٣' },
    num_vier: { de: 'vier', en: '4', ar: '٤' }, num_fuenf: { de: 'fünf', en: '5', ar: '٥' }, num_sechs: { de: 'sechs', en: '6', ar: '٦' },
    num_sieben: { de: 'sieben', en: '7', ar: '٧' }, num_acht: { de: 'acht', en: '8', ar: '٨' }, num_neun: { de: 'neun', en: '9', ar: '٩' },
    num_zehn: { de: 'zehn', en: '10', ar: '١٠' },
    w_wiealt: { de: 'Wie alt bist du?', en: 'How old are you?', ar: 'كام عمرك؟' },
    w_ichbin: { de: 'Ich bin … Jahre alt.', en: 'I am … years old.', ar: 'عمري … سنة.' },
};
export const WORDS3: Record<string, Tr> = {
    w_woher: { de: 'Woher kommst du?', en: 'Where are you from?', ar: 'إنت منين؟' },
    w_komme: { de: 'Ich komme aus …', en: 'I come from …', ar: 'أنا جاي من …' },
    w_wo: { de: 'Wo wohnst du?', en: 'Where do you live?', ar: 'بتسكن فين؟' },
    w_wohne: { de: 'Ich wohne in …', en: 'I live in …', ar: 'أنا ساكن في …' },
    ort_aegypten: { de: 'Ägypten', en: 'Egypt', ar: 'مصر' }, ort_deutschland: { de: 'Deutschland', en: 'Germany', ar: 'ألمانيا' },
    ort_kairo: { de: 'Kairo', en: 'Cairo', ar: 'القاهرة' }, ort_berlin: { de: 'Berlin', en: 'Berlin', ar: 'برلين' },
    w_schoen: { de: 'schön', en: 'nice, beautiful', ar: 'جميل' }, w_bisbald: { de: 'Bis bald!', en: 'See you soon!', ar: 'نشوفك قريب!' },
    col_rot: { de: 'rot', en: 'red', ar: 'أحمر' }, col_blau: { de: 'blau', en: 'blue', ar: 'أزرق' }, col_gruen: { de: 'grün', en: 'green', ar: 'أخضر' },
    col_gelb: { de: 'gelb', en: 'yellow', ar: 'أصفر' }, col_schwarz: { de: 'schwarz', en: 'black', ar: 'أسود' }, col_weiss: { de: 'weiß', en: 'white', ar: 'أبيض' },
    w_farbe: { de: 'die Farbe', en: 'the color', ar: 'اللون' }, w_ball: { de: 'der Ball', en: 'the ball', ar: 'الكورة' },
    w_himmel: { de: 'der Himmel', en: 'the sky', ar: 'السما' }, w_gras: { de: 'das Gras', en: 'the grass', ar: 'العشب' },
};
Object.assign(WORDS, WORDS2, WORDS3);

export type Ex =
    | { k: 'listen'; audio: string; answer: string; options: string[] }
    | { k: 'img'; img: string; answer: string; options: string[]; q?: string }
    | { k: 'reply'; line: string; answer: string; options: string[] }
    | { k: 'build'; line: string; tokens: string[]; extra: string[] }
    | { k: 'match' }
    | { k: 'chat' }
    | { k: 'tf'; de: string; mean: string; truth: boolean }
    | { k: 'intro'; word: string; mean: string }
    | { k: 'meaning'; word: string; mean: string; options: string[] }
    | { k: 'missing'; word: string; mean: string; idx: number; idxs?: number[] }
    | { k: 'spell'; word: string; mean: string }
    | { k: 'odd'; options: string[]; answer: string }
    | { k: 'sent'; sentence: string; tokens: string[] };

export const PLAN: Ex[] = [
    { k: 'listen', audio: 'w_hallo', answer: 'Hallo', options: ['Hallo', 'Tschüss', 'Danke', 'Gut'] },
    { k: 'img', img: 'morning', answer: 'Guten Morgen', options: ['Guten Morgen', 'Guten Tag', 'Guten Abend'] },
    { k: 'img', img: 'evening', answer: 'Guten Abend', options: ['Guten Morgen', 'Guten Abend', 'Guten Tag'] },
    { k: 'listen', audio: 'w_tschuess', answer: 'Tschüss', options: ['Hallo', 'Tschüss', 'Danke', 'Gut'] },
    { k: 'reply', line: 'd3', answer: 'Gut, danke! Und dir?', options: ['Gut, danke! Und dir?', 'Ich heiße Ben.', 'Guten Abend.'] },
    { k: 'img', img: 'day', answer: 'Guten Tag', options: ['Guten Abend', 'Guten Morgen', 'Guten Tag'] },
    { k: 'build', line: 'd2', tokens: ['Hallo', 'Anna!', 'Ich', 'heiße', 'Ben.'], extra: ['Tschüss', 'gut'] },
    { k: 'match' },
    { k: 'build', line: 'd4', tokens: ['Gut,', 'danke!', 'Und', 'dir?'], extra: ['Hallo', 'heiße'] },
    { k: 'chat' },
];

export const CHAT = [
    { line: 'd1', answer: 'Hallo Anna! Ich heiße Ben.', options: ['Hallo Anna! Ich heiße Ben.', 'Tschüss, Anna!', 'Gut, danke!'] },
    { line: 'd3', answer: 'Gut, danke! Und dir?', options: ['Ich heiße Ben.', 'Guten Morgen.', 'Gut, danke! Und dir?'] },
    { line: 'd5', answer: 'Tschüss, Anna!', options: ['Tschüss, Anna!', 'Ich heiße Anna.', 'Guten Abend, Ben.'] },
];
export type ChatTurn = { line: string; reply: string; answer: string; options: string[] };
export type Lesson = {
    id: string; unit: Tr2; title: Tr2; sub: Tr2; s2: Tr2; s3: Tr2; emoji: string;
    scene?: string; review?: boolean; dialogue: string[]; words: string[]; match: string[]; plan: Ex[]; chat: ChatTurn[];
};
type Tr2 = { en: string; ar: string };
const CHAT1: ChatTurn[] = CHAT.map((c, i) => ({ ...c, reply: ['d2', 'd4', 'd7'][i] }));
const NUMS = ['num_eins', 'num_zwei', 'num_drei', 'num_vier', 'num_fuenf', 'num_sechs', 'num_sieben', 'num_acht', 'num_neun', 'num_zehn'];
export const LESSONS: Lesson[] = [
    {
        id: 'l1', emoji: '👋', unit: { en: 'A1 · Lesson 1', ar: 'A1 · الدرس ١' }, title: { en: 'Hallo! Meet Anna and Ben', ar: 'Hallo! قابل آنا وبن' },
        sub: { en: 'Greet people, say your name, ask "How are you?" and say goodbye.', ar: 'سلّم على الناس، قول اسمك، اسأل "كيف حالك؟" وودّع.' },
        s2: { en: 'Learn 10 phrases', ar: 'اتعلم ١٠ عبارات' }, s3: { en: 'Play 10 challenges', ar: 'العب ١٠ تحديات' },
        dialogue: DIALOGUE, words: WORD_ORDER, match: MATCH_IDS, plan: PLAN, chat: CHAT1,
    },
    {
        id: 'l2', emoji: '🔢', unit: { en: 'A1 · Lesson 2', ar: 'A1 · الدرس ٢' }, title: { en: 'Wie alt bist du? Numbers 1–10', ar: 'Wie alt bist du؟ الأرقام ١–١٠' },
        sub: { en: 'Count from one to ten and say how old you are.', ar: 'عُدّ من واحد لعشرة وقول عمرك كام.' },
        s2: { en: 'Learn 12 words', ar: 'اتعلم ١٢ كلمة' }, s3: { en: 'Play 10 challenges', ar: 'العب ١٠ تحديات' },
        dialogue: ['n1', 'n2', 'n3', 'n4', 'n5', 'n6'], words: [...NUMS, 'w_wiealt', 'w_ichbin'],
        match: ['num_drei', 'num_fuenf', 'num_sechs', 'num_sieben', 'num_acht', 'num_zehn'],
        plan: [
            { k: 'listen', audio: 'num_drei', answer: 'drei', options: ['drei', 'vier', 'zwei', 'acht'] },
            { k: 'listen', audio: 'num_sieben', answer: 'sieben', options: ['sieben', 'sechs', 'neun', 'eins'] },
            { k: 'reply', line: 'n1', answer: 'Ich bin neun Jahre alt. Und du?', options: ['Ich bin neun Jahre alt. Und du?', 'Ich heiße Ben.', 'Super! Tschüss, Anna!'] },
            { k: 'listen', audio: 'num_zehn', answer: 'zehn', options: ['zehn', 'neun', 'acht', 'fünf'] },
            { k: 'build', line: 'n3', tokens: ['Ich', 'bin', 'zehn', 'Jahre', 'alt.'], extra: ['neun', 'Wie'] },
            { k: 'match' },
            { k: 'listen', audio: 'num_acht', answer: 'acht', options: ['acht', 'eins', 'fünf', 'zehn'] },
            { k: 'build', line: 'n2', tokens: ['Ich', 'bin', 'neun', 'Jahre', 'alt.', 'Und', 'du?'], extra: ['zehn', 'heiße'] },
            { k: 'listen', audio: 'num_fuenf', answer: 'fünf', options: ['fünf', 'vier', 'sechs', 'zwei'] },
            { k: 'chat' },
        ],
        chat: [
            { line: 'n1', reply: 'n2', answer: 'Ich bin neun Jahre alt. Und du?', options: ['Ich bin neun Jahre alt. Und du?', 'Ich heiße Ben.', 'Guten Abend.'] },
            { line: 'n3', reply: 'n4', answer: 'Wir zählen! Eins, zwei, drei, vier, fünf.', options: ['Wir zählen! Eins, zwei, drei, vier, fünf.', 'Hallo Anna!', 'Danke, gut.'] },
            { line: 'n5', reply: 'n6', answer: 'Super! Tschüss, Anna!', options: ['Super! Tschüss, Anna!', 'Ich bin zehn Jahre alt.', 'Guten Morgen.'] },
        ],
    },
];
const C = ['col_rot', 'col_blau', 'col_gruen', 'col_gelb', 'col_schwarz', 'col_weiss'];
LESSONS.push(
    {
        id: 'l3', emoji: '🌍', unit: { en: 'A1 · Lesson 3', ar: 'A1 · الدرس ٣' }, title: { en: 'Woher kommst du? Where are you from?', ar: 'Woher kommst du؟ إنت منين؟' },
        sub: { en: 'Say where you come from and where you live.', ar: 'قول إنت منين وساكن فين.' },
        s2: { en: 'Learn 10 words', ar: 'اتعلم ١٠ كلمات' }, s3: { en: 'Play 10 challenges', ar: 'العب ١٠ تحديات' },
        dialogue: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7'],
        words: ['w_woher', 'w_komme', 'w_wo', 'w_wohne', 'ort_aegypten', 'ort_deutschland', 'ort_kairo', 'ort_berlin', 'w_schoen', 'w_bisbald'],
        match: ['ort_aegypten', 'ort_deutschland', 'ort_kairo', 'ort_berlin', 'w_schoen', 'w_bisbald'],
        plan: [
            { k: 'listen', audio: 'ort_aegypten', answer: 'Ägypten', options: ['Ägypten', 'Deutschland', 'Kairo', 'Berlin'] },
            { k: 'listen', audio: 'ort_deutschland', answer: 'Deutschland', options: ['Deutschland', 'Ägypten', 'Berlin', 'Kairo'] },
            { k: 'reply', line: 'h1', answer: 'Ich komme aus Ägypten. Und du?', options: ['Ich komme aus Ägypten. Und du?', 'Ich bin zehn Jahre alt.', 'Ich heiße Ben.'] },
            { k: 'listen', audio: 'ort_kairo', answer: 'Kairo', options: ['Kairo', 'Berlin', 'Ägypten', 'Deutschland'] },
            { k: 'build', line: 'h3', tokens: ['Ich', 'komme', 'aus', 'Deutschland.'], extra: ['in', 'wohne'] },
            { k: 'match' },
            { k: 'reply', line: 'h4', answer: 'Ich wohne in Berlin. Und du?', options: ['Ich wohne in Berlin. Und du?', 'Ich heiße Ben.', 'Ich bin zehn Jahre alt.'] },
            { k: 'listen', audio: 'ort_berlin', answer: 'Berlin', options: ['Berlin', 'Kairo', 'Deutschland', 'Ägypten'] },
            { k: 'build', line: 'h6', tokens: ['Ich', 'wohne', 'in', 'Kairo.'], extra: ['komme', 'aus'] },
            { k: 'chat' },
        ],
        chat: [
            { line: 'h1', reply: 'h2', answer: 'Ich komme aus Ägypten. Und du?', options: ['Ich komme aus Ägypten. Und du?', 'Ich heiße Ben.', 'Ich bin zehn Jahre alt.'] },
            { line: 'h3', reply: 'h4', answer: 'Wo wohnst du?', options: ['Wo wohnst du?', 'Guten Abend.', 'Ich heiße Ben.'] },
            { line: 'h5', reply: 'h6', answer: 'Ich wohne in Kairo.', options: ['Ich wohne in Kairo.', 'Ich bin neun Jahre alt.', 'Hallo Anna!'] },
        ],
    },
    {
        id: 'l4', emoji: '🎨', unit: { en: 'A1 · Lesson 4', ar: 'A1 · الدرس ٤' }, title: { en: 'Welche Farbe? Colors', ar: 'Welche Farbe؟ الألوان' },
        sub: { en: 'Name six colors and say what color things are.', ar: 'سمّي ٦ ألوان وقول لون الحاجات.' },
        s2: { en: 'Learn 10 words', ar: 'اتعلم ١٠ كلمات' }, s3: { en: 'Play 10 challenges', ar: 'العب ١٠ تحديات' },
        dialogue: ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7'],
        words: [...C, 'w_farbe', 'w_ball', 'w_himmel', 'w_gras'], match: C,
        plan: [
            { k: 'img', img: 'rot', q: 'colorQ', answer: 'rot', options: ['rot', 'blau', 'gelb', 'grün'] },
            { k: 'img', img: 'blau', q: 'colorQ', answer: 'blau', options: ['blau', 'rot', 'schwarz', 'weiß'] },
            { k: 'listen', audio: 'col_gruen', answer: 'grün', options: ['grün', 'gelb', 'blau', 'rot'] },
            { k: 'img', img: 'gelb', q: 'colorQ', answer: 'gelb', options: ['gelb', 'grün', 'weiß', 'schwarz'] },
            { k: 'reply', line: 'f2', answer: 'Der Ball ist rot.', options: ['Der Ball ist rot.', 'Ich heiße Ben.', 'Bis bald, Ben!'] },
            { k: 'match' },
            { k: 'build', line: 'f5', tokens: ['Der', 'Himmel', 'ist', 'blau.'], extra: ['rot', 'Ball'] },
            { k: 'img', img: 'schwarz', q: 'colorQ', answer: 'schwarz', options: ['schwarz', 'weiß', 'blau', 'gelb'] },
            { k: 'build', line: 'f7', tokens: ['Das', 'Gras', 'ist', 'grün.'], extra: ['blau', 'Der'] },
            { k: 'chat' },
        ],
        chat: [
            { line: 'f1', reply: 'f2', answer: 'Welche Farbe hat der Ball?', options: ['Welche Farbe hat der Ball?', 'Ich heiße Ben.', 'Guten Abend.'] },
            { line: 'f3', reply: 'f4', answer: 'Und der Himmel?', options: ['Und der Himmel?', 'Ich wohne in Kairo.', 'Danke, gut.'] },
            { line: 'f5', reply: 'f6', answer: 'Und das Gras?', options: ['Und das Gras?', 'Tschüss, Anna!', 'Ich bin neun Jahre alt.'] },
        ],
    },
);

export const LINES5: Record<string, Tr & { who: 'Anna' | 'Ben' }> = {
    m1: { who: 'Anna', de: 'Das ist meine Familie.', en: 'This is my family.', ar: 'دي عيلتي.' },
    m2: { who: 'Ben', de: 'Wer ist das?', en: 'Who is that?', ar: 'مين دي؟' },
    m3: { who: 'Anna', de: 'Das ist meine Mama.', en: 'That is my mom.', ar: 'دي ماما.' },
    m4: { who: 'Ben', de: 'Und das?', en: 'And that?', ar: 'وده؟' },
    m5: { who: 'Anna', de: 'Das ist mein Papa.', en: 'That is my dad.', ar: 'ده بابا.' },
    m6: { who: 'Ben', de: 'Und wer ist das?', en: 'And who is that?', ar: 'ومين ده؟' },
    m7: { who: 'Anna', de: 'Das ist mein Bruder. Und das ist meine Schwester.', en: 'That is my brother. And that is my sister.', ar: 'ده أخويا. ودي أختي.' },
};
Object.assign(LINES, LINES5);
export const WORDS5: Record<string, Tr> = {
    w_familie: { de: 'die Familie', en: 'the family', ar: 'العيلة' },
    fam_mama: { de: 'die Mama', en: 'mom', ar: 'ماما' }, fam_papa: { de: 'der Papa', en: 'dad', ar: 'بابا' },
    fam_bruder: { de: 'der Bruder', en: 'brother', ar: 'الأخ' }, fam_schwester: { de: 'die Schwester', en: 'sister', ar: 'الأخت' },
    fam_oma: { de: 'die Oma', en: 'grandma', ar: 'تيتة' }, fam_opa: { de: 'der Opa', en: 'grandpa', ar: 'جدو' },
    w_mein: { de: 'mein / meine', en: 'my', ar: 'بتاعي' }, w_werist: { de: 'Wer ist das?', en: 'Who is that?', ar: 'مين ده؟' },
    w_dasist: { de: 'Das ist …', en: 'That is …', ar: 'ده …' },
};
Object.assign(WORDS, WORDS5);
const FAM = ['fam_mama', 'fam_papa', 'fam_bruder', 'fam_schwester', 'fam_oma', 'fam_opa'];
LESSONS.push({
    id: 'l5', scene: 'family', emoji: '👨‍👩‍👧', unit: { en: 'A1 · Lesson 5', ar: 'A1 · الدرس ٥' }, title: { en: 'Meine Familie', ar: 'Meine Familie · عيلتي' },
    sub: { en: 'Name your family and say who is who.', ar: 'سمّي أفراد عيلتك وقول مين هو مين.' },
    s2: { en: 'Learn 10 words', ar: 'اتعلم ١٠ كلمات' }, s3: { en: 'Play 10 challenges', ar: 'العب ١٠ تحديات' },
    dialogue: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7'],
    words: ['w_familie', ...FAM, 'w_mein', 'w_werist', 'w_dasist'], match: FAM,
    plan: [
        { k: 'listen', audio: 'fam_mama', answer: 'die Mama', options: ['die Mama', 'der Papa', 'die Oma', 'die Schwester'] },
        { k: 'listen', audio: 'fam_bruder', answer: 'der Bruder', options: ['der Bruder', 'der Papa', 'der Opa', 'die Schwester'] },
        { k: 'reply', line: 'm2', answer: 'Das ist meine Mama.', options: ['Das ist meine Mama.', 'Ich wohne in Kairo.', 'Der Ball ist rot.'] },
        { k: 'listen', audio: 'fam_papa', answer: 'der Papa', options: ['der Papa', 'der Opa', 'der Bruder', 'die Mama'] },
        { k: 'build', line: 'm3', tokens: ['Das', 'ist', 'meine', 'Mama.'], extra: ['mein', 'Papa'] },
        { k: 'match' },
        { k: 'reply', line: 'm6', answer: 'Das ist mein Bruder. Und das ist meine Schwester.', options: ['Das ist mein Bruder. Und das ist meine Schwester.', 'Ich bin zehn Jahre alt.', 'Tschüss, Anna!'] },
        { k: 'listen', audio: 'fam_schwester', answer: 'die Schwester', options: ['die Schwester', 'die Oma', 'die Mama', 'der Bruder'] },
        { k: 'build', line: 'm5', tokens: ['Das', 'ist', 'mein', 'Papa.'], extra: ['meine', 'Oma'] },
        { k: 'chat' },
    ],
    chat: [
        { line: 'm1', reply: 'm2', answer: 'Wer ist das?', options: ['Wer ist das?', 'Ich heiße Ben.', 'Guten Abend.'] },
        { line: 'm3', reply: 'm4', answer: 'Und das?', options: ['Und das?', 'Ich wohne in Kairo.', 'Tschüss, Anna!'] },
        { line: 'm5', reply: 'm6', answer: 'Und wer ist das?', options: ['Und wer ist das?', 'Ich bin zehn Jahre alt.', 'Guten Abend.'] },
    ],
});

export const LINES6: Record<string, Tr & { who: 'Anna' | 'Ben' }> = {
    e1: { who: 'Anna', de: 'Hast du Hunger, Ben?', en: 'Are you hungry, Ben?', ar: 'إنت جعان يا بن؟' },
    e2: { who: 'Ben', de: 'Ja! Ich möchte Brot, bitte.', en: 'Yes! I would like bread, please.', ar: 'أيوه! عايز عيش لو سمحتِ.' },
    e3: { who: 'Anna', de: 'Hier, bitte. Was möchtest du trinken?', en: 'Here you go. What would you like to drink?', ar: 'اتفضل. عايز تشرب إيه؟' },
    e4: { who: 'Ben', de: 'Ich möchte Milch, bitte.', en: 'I would like milk, please.', ar: 'عايز لبن لو سمحتِ.' },
    e5: { who: 'Anna', de: 'Hier, bitte. Guten Appetit!', en: 'Here you go. Enjoy your meal!', ar: 'اتفضل. بالهنا والشفا!' },
    e6: { who: 'Ben', de: 'Danke! Lecker!', en: 'Thanks! Yummy!', ar: 'شكرًا! طعمه حلو!' },
};
Object.assign(LINES, LINES6);
export const WORDS6: Record<string, Tr> = {
    food_brot: { de: 'das Brot', en: 'bread', ar: 'العيش' }, food_milch: { de: 'die Milch', en: 'milk', ar: 'اللبن' },
    food_wasser: { de: 'das Wasser', en: 'water', ar: 'المية' }, food_apfel: { de: 'der Apfel', en: 'apple', ar: 'التفاحة' },
    food_tee: { de: 'der Tee', en: 'tea', ar: 'الشاي' }, food_saft: { de: 'der Saft', en: 'juice', ar: 'العصير' },
    w_bitte: { de: 'bitte', en: 'please / here you go', ar: 'لو سمحت / اتفضل' }, w_moechte: { de: 'Ich möchte …', en: 'I would like …', ar: 'عايز …' },
    w_appetit: { de: 'Guten Appetit!', en: 'Enjoy your meal!', ar: 'بالهنا والشفا!' }, w_lecker: { de: 'lecker', en: 'tasty, yummy', ar: 'طعمه حلو' },
};
Object.assign(WORDS, WORDS6);
const FOOD = ['food_brot', 'food_milch', 'food_wasser', 'food_apfel', 'food_tee', 'food_saft'];
LESSONS.push({
    id: 'l6', scene: 'food', emoji: '🍎', unit: { en: 'A1 · Lesson 6', ar: 'A1 · الدرس ٦' }, title: { en: 'Ich möchte … Food and drink', ar: 'Ich möchte · الأكل والشرب' },
    sub: { en: 'Name six foods and drinks and ask for something politely.', ar: 'سمّي ٦ أكلات ومشروبات واطلب حاجة بأدب.' },
    s2: { en: 'Learn 10 words', ar: 'اتعلم ١٠ كلمات' }, s3: { en: 'Play 10 challenges', ar: 'العب ١٠ تحديات' },
    dialogue: ['e1', 'e2', 'e3', 'e4', 'e5', 'e6'],
    words: [...FOOD, 'w_bitte', 'w_moechte', 'w_appetit', 'w_lecker'], match: FOOD,
    plan: [
        { k: 'img', img: 'apfel', q: 'foodQ', answer: 'der Apfel', options: ['der Apfel', 'das Brot', 'die Milch', 'der Tee'] },
        { k: 'listen', audio: 'food_wasser', answer: 'das Wasser', options: ['das Wasser', 'der Saft', 'die Milch', 'der Tee'] },
        { k: 'img', img: 'milch', q: 'foodQ', answer: 'die Milch', options: ['die Milch', 'das Wasser', 'der Saft', 'der Apfel'] },
        { k: 'reply', line: 'e1', answer: 'Ja! Ich möchte Brot, bitte.', options: ['Ja! Ich möchte Brot, bitte.', 'Ich wohne in Kairo.', 'Tschüss, Anna!'] },
        { k: 'build', line: 'e4', tokens: ['Ich', 'möchte', 'Milch,', 'bitte.'], extra: ['Wasser', 'Hunger'] },
        { k: 'match' },
        { k: 'img', img: 'saft', q: 'foodQ', answer: 'der Saft', options: ['der Saft', 'der Tee', 'das Wasser', 'die Milch'] },
        { k: 'build', line: 'e2', tokens: ['Ja!', 'Ich', 'möchte', 'Brot,', 'bitte.'], extra: ['Milch', 'Hunger'] },
        { k: 'listen', audio: 'food_tee', answer: 'der Tee', options: ['der Tee', 'der Saft', 'das Brot', 'der Apfel'] },
        { k: 'chat' },
    ],
    chat: [
        { line: 'e1', reply: 'e2', answer: 'Ja! Ich möchte Brot, bitte.', options: ['Ja! Ich möchte Brot, bitte.', 'Ich heiße Ben.', 'Tschüss, Anna!'] },
        { line: 'e3', reply: 'e4', answer: 'Ich möchte Milch, bitte.', options: ['Ich möchte Milch, bitte.', 'Ich wohne in Kairo.', 'Ich heiße Ben.'] },
        { line: 'e5', reply: 'e6', answer: 'Danke! Lecker!', options: ['Danke! Lecker!', 'Ich bin zehn Jahre alt.', 'Tschüss, Anna!'] },
    ],
});

LESSONS.push({
    id: 'l7', review: true, emoji: '⭐', unit: { en: 'A1 · Review', ar: 'A1 · مراجعة' }, title: { en: 'Review: Lessons 1–6', ar: 'مراجعة الدروس ١–٦' },
    sub: { en: 'A mix of everything so far.', ar: 'خليط من كل اللي اتعلمناه.' },
    s2: { en: '', ar: '' }, s3: { en: 'Play 10 challenges', ar: 'العب ١٠ تحديات' },
    dialogue: [], words: [], match: ['w_hallo', 'num_drei', 'fam_mama', 'col_rot', 'food_brot', 'ort_kairo'],
    plan: [
        { k: 'listen', audio: 'w_hallo', answer: 'Hallo', options: ['Hallo', 'Tschüss', 'Danke', 'Gut'] },
        { k: 'listen', audio: 'num_sieben', answer: 'sieben', options: ['sieben', 'sechs', 'neun', 'eins'] },
        { k: 'img', img: 'rot', q: 'colorQ', answer: 'rot', options: ['rot', 'blau', 'gelb', 'grün'] },
        { k: 'listen', audio: 'ort_kairo', answer: 'Kairo', options: ['Kairo', 'Berlin', 'Ägypten', 'Deutschland'] },
        { k: 'img', img: 'apfel', q: 'foodQ', answer: 'der Apfel', options: ['der Apfel', 'das Brot', 'die Milch', 'der Tee'] },
        { k: 'reply', line: 'm2', answer: 'Das ist meine Mama.', options: ['Das ist meine Mama.', 'Ich bin zehn Jahre alt.', 'Tschüss, Anna!'] },
        { k: 'build', line: 'h6', tokens: ['Ich', 'wohne', 'in', 'Kairo.'], extra: ['komme', 'aus'] },
        { k: 'match' },
        { k: 'reply', line: 'd3', answer: 'Gut, danke! Und dir?', options: ['Gut, danke! Und dir?', 'Ich wohne in Kairo.', 'Der Ball ist rot.'] },
        { k: 'chat' },
    ],
    chat: [
        { line: 'd1', reply: 'd2', answer: 'Hallo Anna! Ich heiße Ben.', options: ['Hallo Anna! Ich heiße Ben.', 'Tschüss, Anna!', 'Ich wohne in Kairo.'] },
        { line: 'h1', reply: 'h2', answer: 'Ich komme aus Ägypten. Und du?', options: ['Ich komme aus Ägypten. Und du?', 'Ich bin zehn Jahre alt.', 'Ich heiße Ben.'] },
        { line: 'f1', reply: 'f2', answer: 'Welche Farbe hat der Ball?', options: ['Welche Farbe hat der Ball?', 'Wer ist das?', 'Tschüss, Anna!'] },
    ],
});
export const LS: { cur: Lesson } = { cur: LESSONS[0] };

// audio key lookup for any German text used in options
export const AUDIO_BY_TEXT: Record<string, string> = {
    'Hallo': 'w_hallo', 'Tschüss': 'w_tschuess', 'Danke': 'w_danke', 'Gut': 'w_gut', 'Guten Morgen': 'w_morgen', 'Guten Tag': 'w_tag', 'Guten Abend': 'w_abend',
    'Gut, danke! Und dir?': 'd4', 'Hallo Anna! Ich heiße Ben.': 'd2', 'Tschüss, Anna!': 'd7', 'Ich heiße Ben.': 'x_name',
    'Ich bin neun Jahre alt. Und du?': 'n2', 'Ich bin zehn Jahre alt.': 'n3', 'Wir zählen! Eins, zwei, drei, vier, fünf.': 'n4', 'Super! Tschüss, Anna!': 'n6',
    'Ich komme aus Ägypten. Und du?': 'h2', 'Ich komme aus Deutschland.': 'h3', 'Wo wohnst du?': 'w_wo', 'Ich wohne in Berlin. Und du?': 'h5', 'Ich wohne in Kairo.': 'h6',
    'Ägypten': 'ort_aegypten', 'Deutschland': 'ort_deutschland', 'Kairo': 'ort_kairo', 'Berlin': 'ort_berlin',
    'Welche Farbe hat der Ball?': 'f2', 'Der Ball ist rot.': 'f3', 'Und der Himmel?': 'f4', 'Der Himmel ist blau.': 'f5', 'Und das Gras?': 'f6', 'Das Gras ist grün.': 'f7',
    'rot': 'col_rot', 'blau': 'col_blau', 'grün': 'col_gruen', 'gelb': 'col_gelb', 'schwarz': 'col_schwarz', 'weiß': 'col_weiss',
    'eins': 'num_eins', 'zwei': 'num_zwei', 'drei': 'num_drei', 'vier': 'num_vier', 'fünf': 'num_fuenf', 'sechs': 'num_sechs', 'sieben': 'num_sieben', 'acht': 'num_acht', 'neun': 'num_neun', 'zehn': 'num_zehn',
};

Object.assign(AUDIO_BY_TEXT, {
    'Das ist meine Mama.': 'm3', 'Wer ist das?': 'm2', 'Und das?': 'm4', 'Und wer ist das?': 'm6', 'Das ist mein Bruder. Und das ist meine Schwester.': 'm7',
    'Ja! Ich möchte Brot, bitte.': 'e2', 'Ich möchte Milch, bitte.': 'e4', 'Danke! Lecker!': 'e6',
    'das Brot': 'food_brot', 'die Milch': 'food_milch', 'das Wasser': 'food_wasser', 'der Apfel': 'food_apfel', 'der Tee': 'food_tee', 'der Saft': 'food_saft',
    'die Mama': 'fam_mama', 'der Papa': 'fam_papa', 'der Bruder': 'fam_bruder', 'die Schwester': 'fam_schwester', 'die Oma': 'fam_oma', 'der Opa': 'fam_opa',
});
