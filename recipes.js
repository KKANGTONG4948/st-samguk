// 프롬 조합표. 프롬을 더하거나 빼거나 순서를 바꿀 때는 이 파일만 고친다.
// 설정 화면의 ‘기능별 조합’과 실제 요청이 모두 이 표를 읽는다.
//
// 1) pieces  — 프롬 조각 목록. 조각 하나가 prompts 폴더의 텍스트 파일 하나다.


//    열쇠: [설정 화면에 보일 이름, 파일 이름, 본문에 쓸 수 있는 매크로(있으면)]
//    조각을 더하려면 prompts 폴더에 파일을 만들고 여기에 한 줄을 적는다.
//    열쇠는 저장한 문안을 찾는 이름이다. 바꾸면 사용자가 고쳐 둔 글과 이어지지 않는다.
// 2) recipes — 기능마다 쓰는 조각과 순서. 위에서 아래로 이어 붙인다.
// 3) slots   — @로 시작하는 자리의 이름과 들어가는 조건. 고르는 규칙은 prompts.js에 있다.
// 4) retired — 이제 쓰지 않는 옛 열쇠. 사용자가 고쳐 저장한 글만 설정 화면에 따로 보여 준다.
//
// 나라별 문서 서식은 한 나라가 한 파일이다. 문서 공통의 {{문서 서식}} 자리에 그 나라, 그 종류의 구간만 들어간다.

// 출력 형식(JSON 모양과 개수)은 결과를 읽는 코드와 짝이라 council.js와 sim.js가 맨 끝에 붙인다.

const 문서='{{문서종류}} {{발신국}} {{발신자}} {{수신국}} {{수신자}}';
export const pieces = {
    '공통': {
        common: ['전체 공통', 'common', '{{해당국가}} {{language}}'],
        sources: ['본 RP 자료 적용 기준', 'source-policy'],
        paper: ['문서 공통', 'paper', 문서+' {{문서 서식}}'],
        talk: ['대화 공통', 'talk', '{{해당국가}} {{language}}'],
    },
    '나라별 문서 서식': {
        form_고구려: ['고구려 문서 관습', 'form-goguryeo'],
        form_백제: ['백제 문서 관습', 'form-baekje'],
        form_신라: ['신라 문서 관습', 'form-silla'],
        form_당나라: ['당 문서 관습', 'form-tang'],
        form_왜국: ['왜 문서 관습', 'form-wa'],
    },
    '문서': {
        guide_상소: ['상소 지침', 'guide-petition', 문서],
        guide_교지: ['교지 지침', 'guide-edict', 문서],
        guide_공표문: ['공표문·방 지침', 'guide-notice', 문서],
        guide_domestic: ['내정 보고 지침', 'guide-report-domestic', 문서],
        guide_diplomacy: ['외교 보고 지침', 'guide-report-diplomacy', 문서],
        guide_war: ['전황 보고 지침', 'guide-report-war', 문서],
        guide_follow: ['후속 보고 지침', 'guide-report-follow-up', 문서],
    },
    '기능': {
        petition: ['서신 작성 기능', 'do-letter', 문서],
        edict: ['왕의 문서 발신 기능', 'do-edict', 문서],
        council: ['군의 기능', 'council', '{{발언 수}}'],
        open_letter: ['서신에서 군의 시작', 'council-from-letter'],
        motion: ['왕의 의견 제시 기능', 'council-from-motion'],
        open_plain: ['군의 시작 기능', 'council-plain'],
        more: ['더보기 ( > )', 'council-more'],
        speakers: ['신하 이름 표시', 'speakers'],
        reaction: ['예상 반응 기능', 'do-reaction', '{{발언 수}}'],
        react_ministers: ['지배층의 예상 반응', 'do-reaction-court'],
        react_people: ['백성들의 예상 반응', 'do-reaction-people'],
        plans: ['책략 생성', 'do-plans'],
        review: ['책략 검토', 'do-review'],
    },
    '본 RP 전달': {
        background: ['기본', 'main-rp'],
        main_orders: ['왕명 문서', 'main-orders'],
        main_power: ['왕명 집행에 따른 국력 반영', 'main-power'],
    },
    '보조 설정': {
        fit: ['국력 적합성 판단', 'national-power'],
        metrics: ['국가 규약 · 지표의 의미', 'metrics'],
        country: ['국적 확인', 'nationality'],
        translate_separate: ['번역 · 따로 요청할 때', 'translate-separate'],
        translate_together: ['번역 · 생성과 함께 받을 때', 'translate-together'],
    },
};

export const recipes = {
    petition:  ['common', 'sources', 'paper', '@문서지침', 'petition', '@자료'],
    edict:     ['common', 'sources', 'paper', '@문서지침', 'edict', '@자료'],

    // 내정·외교·전쟁의 군의가 모두 이 세 줄을 쓴다. 시작하는 길만 @개회에서 갈린다.
    open:      ['common', 'sources', 'talk', 'council', '@개회', '@이름표시', '@자료'],
    speak:     ['common', 'sources', 'talk', 'council', '@이름표시', '@자료'],
    debate:    ['common', 'sources', 'talk', 'council', 'more', '@이름표시', '@자료'],
    draft:     ['common', 'sources', 'talk', 'motion', '@자료'],

    // 두 예상 반응은 같은 기능이다. 문화, 진입 지침, 대화 이력만 다르다.
    ministers: ['common', 'sources', 'talk', 'reaction', 'react_ministers', '@이어보기', '@자료'],
    forecast:  ['common', 'sources', 'talk', 'reaction', 'react_people', '@이어보기', '@자료'],

    plans:     ['common', 'sources', 'plans', 'metrics', '@국력', '@자료'],
    review:    ['common', 'sources', 'review', 'metrics', '@국력', '@자료'],


    country:   ['country'],
    translate: ['translate_separate'],
    // 본 RP에 넣는 묶음. @자료는 전달할 기록과 현안이다. 나머지 @는 그런 기록이 있을 때만 들어간다.
    main:      ['background', '@자료', '@왕명문서', '@집행효과'],
    // 전달할 현안이 하나도 없을 때
    main_idle: [],
};

// 자리: [보일 이름, 들어가는 조건]
export const slots = {
    '@문서지침': ['문서 종류 지침', '이번 문서 종류의 지침 하나. 보고문은 내정·외교·전황 중 하나, 앞선 왕명의 경과를 아뢸 때만 후속 보고 지침을 더함'],
    '@개회': ['군의를 여는 문구', '들어온 길에 맞는 하나'],
    '@이름표시': ['신하 이름 표시', '현재 활성화된 자국 명단 사용 시'],
    '@이어보기': ['더보기 ( > )', '앞서 예상한 대화에 이어 쓸 때'],
    '@국력': ['국력 적합성 판단', '상태창에 국력 수치가 있을 때'],
    '@자료': ['본 RP 정보, 같은 현안의 기록, 입력 자료', '위는 시스템 지시로, 여기부터는 사용자 자료로 보냄'],
    '@왕명문서': ['왕명 문서', '왕의 결정이나 최종 문서를 전달할 때'],
    '@집행효과': ['왕명 집행에 따른 국력 반영', '책략 집행으로 확정된 국력 변동을 전달할 때. 상태창이 그 수치를 받아 적을 때까지'],
};
// @개회에 들어가는 하나. 왕이 자기 말을 직접 전송해 시작한 군의에는 아무것도 넣지 않는다.
export const openings = {
    letter: ['open_letter', '상소·보고문에서 군의를 열 때'],
    motion: ['motion', '내정에서 직접 올린 안건으로 군의를 열 때'],
    plain: ['open_plain', '서신도 왕의 방안도 없는 제안, 다시 열린 현안일 때'],
};
// @자료에 다른 것이 들어가는 기능
export const materials = {
    ministers: ['문서 작성 시점의 본 RP 자료, 현안 기록, 교지 또는 공표문', '이어 볼 때는 해당 문서의 지배층 예상 대화만 덧붙임'],
    forecast: ['문서 작성 시점의 본 RP 자료, 현안 기록, 방의 본문', '이어 볼 때는 해당 문서의 백성 예상 대화만 덧붙임'],
    main: ['미결 현안과 아직 전달하지 않은 실제 기록', '집행으로 확정된 국력 수치는 변동 전후 값으로 따로 묶음'],
    translate: ['번역할 글', '화면에 나온 글만. 다른 자료는 넣지 않음'],
};
// 0.6.1까지 쓰던 열쇠와 이름
export const retired = {
    moods:'국가별 분위기 · 월드인포로 이동',court:'조정 문화 · 카드로 이동',people:'백성 문화 · 카드로 이동',continuity:'사실 관계 · 카드로 이동',
    open: '군의 시작', debate: '회의 지속', speak: '왕의 발언에 대한 답변', draft: '의견 제시',
    ministers: '지배층의 예상 반응 · 예전 문안', forecast: '백성들의 예상 반응 · 예전 문안',
    progress: '집행 경과와 결과 요약', language: '생성 언어', translation: '번역',
    mood_guide: '나라별 분위기 · 공통 해석 지침', mood_고구려: '고구려 분위기', mood_백제: '백제 분위기',
    mood_신라: '신라 분위기', mood_당나라: '당나라 분위기', mood_왜국: '왜국 분위기',
    // 0.8.0에서 국서 수신·발신을 없앴다. 고쳐 둔 글이 있으면 보관만 한다.
    guide_국서: '국서 지침 · 폐지',
};
