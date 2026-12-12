// Extracted study definitions from R10U (SHA-256 372f67773c3918f2edec7f89e322189c424989858d92c7426c03cdbf363582a1).
export default {
  "id": "CARD-01",
  "studies": [
    {
      "aliases": [
        "ecg",
        "electrocardiograma",
        "electrocardiograma de 12 derivaciones"
      ],
      "delay": 5,
      "dynamic": "cardiac-rhythm",
      "id": "g_card01_ecg",
      "label": "ECG de 12 derivaciones urgente",
      "repeatable": true,
      "result": "Ritmo sinusal a 104/min. Elevación del ST de 3 mm en V2–V5 y de 1.5 mm en I/aVL con descenso recíproco en III/aVF: oclusión coronaria anterior aguda.",
      "type": "procedure",
      "protocolKey": "ecg",
      "v2ProtocolContext": true
    },
    {
      "aliases": [
        "troponina",
        "troponina ultrasensible",
        "marcadores cardiacos"
      ],
      "delay": 10,
      "id": "g_card01_troponin",
      "label": "Troponina ultrasensible",
      "repeatable": true,
      "result": "Troponina I ultrasensible 420 ng/L (límite superior 26 ng/L). Un valor inicial no cuantifica por sí solo la extensión y no debe demorar reperfusión.",
      "type": "lab",
      "v2ProtocolContext": true
    },
    {
      "aliases": [
        "hemograma y funcion renal",
        "laboratorio cardiaco",
        "creatinina y electrolitos"
      ],
      "delay": 10,
      "id": "g_card01_labs",
      "label": "Hemograma, creatinina y electrolitos",
      "result": "Hb 14.1 g/dL, plaquetas 238000/mm³, creatinina 0.9 mg/dL, K 4.1 mmol/L, Mg 2.0 mg/dL; sin contraindicación hematológica o renal inicial para estrategia invasiva.",
      "type": "lab",
      "v2ProtocolContext": true,
      "routinePanelKey": "g_card01_labs"
    },
    {
      "aliases": [
        "ecocardiograma",
        "ecografia cardiaca",
        "eco cardiaco"
      ],
      "delay": 10,
      "id": "g_card01_echo",
      "label": "Ecocardiograma a pie de cama",
      "result": "Hipocinesia anteroapical, FEVI estimada 40%, sin derrame pericárdico ni insuficiencia mitral aguda; no retrasa hemodinamia.",
      "type": "imaging",
      "protocolKey": "echo",
      "v2ProtocolContext": true
    },
    {
      "aliases": [
        "radiografía de tórax",
        "radiografía torácica",
        "radiografía tórax",
        "rx tórax",
        "rx de tórax",
        "placa de tórax",
        "radiografia de torax",
        "rx torax",
        "rx de torax",
        "placa de torax",
        "radiografia toracica"
      ],
      "delay": 7,
      "dynamic": "visual-chest",
      "id": "g_card01_v2_cxr",
      "label": "Radiografía de tórax",
      "repeatable": true,
      "result": "Sin edema pulmonar ni consolidación focal en la radiografía de referencia.",
      "type": "imaging",
      "protocolKey": "cxr",
      "v2ProtocolContext": true
    },
    {
      "id": "creatinina",
      "label": "Creatinina sérica",
      "aliases": [
        "creatinina",
        "creatininemia"
      ],
      "type": "lab",
      "delay": 10,
      "result": "Creatinina 0,9 mg/dL.",
      "exactComponent": true,
      "protocolKey": "creatinine",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "potasio",
      "label": "Potasio sérico",
      "aliases": [
        "potasio",
        "kalemia",
        "potasemia"
      ],
      "type": "lab",
      "delay": 10,
      "result": "Potasio 4,1 mmol/L.",
      "exactComponent": true,
      "protocolKey": "potassium",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "magnesio",
      "label": "Magnesio sérico",
      "aliases": [
        "magnesio serico",
        "magnesemia"
      ],
      "type": "lab",
      "delay": 10,
      "result": "Magnesio 2 mg/dL.",
      "exactComponent": true,
      "protocolKey": "magnesium",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_card_01_hemograma",
      "componentId": "hemograma",
      "parentStudyId": "g_card01_labs",
      "label": "Hemograma",
      "aliases": [
        "hemograma",
        "hemograma completo",
        "biometría hemática",
        "cbc"
      ],
      "type": "lab",
      "delay": 10,
      "result": "Hemoglobina 14,1 g/dL; hematocrito 42%; VCM 90 fL; leucocitos 11.100/µL; neutrófilos 75% (8.325/µL); plaquetas 238.000/µL.",
      "exactComponent": true,
      "protocolKey": "cbc",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_card_01_hemoglobina",
      "componentId": "hemoglobina",
      "parentStudyId": "g_card01_labs",
      "label": "Hemoglobina",
      "aliases": [
        "hemoglobina",
        "hb"
      ],
      "type": "lab",
      "delay": 10,
      "result": "Hemoglobina 14,1 g/dL.",
      "exactComponent": true,
      "protocolKey": "hb",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_card_01_plaquetas",
      "componentId": "plaquetas",
      "parentStudyId": "g_card01_labs",
      "label": "Recuento de plaquetas",
      "aliases": [
        "plaquetas",
        "recuento de plaquetas",
        "recuento plaquetario"
      ],
      "type": "lab",
      "delay": 10,
      "result": "Plaquetas 238.000/µL.",
      "exactComponent": true,
      "protocolKey": "platelets",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_card_01_renal",
      "componentId": "renal",
      "parentStudyId": "g_card01_labs",
      "label": "Función renal",
      "aliases": [
        "función renal",
        "perfil renal"
      ],
      "type": "lab",
      "delay": 10,
      "result": "Urea 33 mg/dL; creatinina 0,9 mg/dL.",
      "exactComponent": true,
      "protocolKey": "renal",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_card_01_ionograma",
      "componentId": "ionograma",
      "parentStudyId": "g_card01_labs",
      "label": "Ionograma",
      "aliases": [
        "ionograma",
        "electrolitos",
        "electrolitos séricos"
      ],
      "type": "lab",
      "delay": 10,
      "result": "Sodio 139 mmol/L; potasio 4,1 mmol/L; magnesio 2 mg/dL.",
      "exactComponent": true,
      "protocolKey": "electrolytes",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_card01_ecg_right",
      "label": "ECG de precordiales derechas V3R y V4R",
      "aliases": [
        "ecg derecho",
        "ecg precordiales derechas",
        "precordiales derechas",
        "derivaciones derechas",
        "v3r",
        "v4r",
        "v3r y v4r"
      ],
      "type": "procedure",
      "delay": 5,
      "exactComponent": true,
      "result": "Derivaciones derechas V3R y V4R sin elevación del ST en este perfil.",
      "protocolKey": "right_ecg",
      "v2ProtocolContext": true
    },
    {
      "id": "g_card01_ecg_posterior",
      "label": "ECG de derivaciones posteriores V7 a V9",
      "aliases": [
        "ecg posterior",
        "derivaciones posteriores",
        "precordiales posteriores",
        "v7 v8 v9",
        "v7 a v9",
        "v7",
        "v8",
        "v9"
      ],
      "type": "procedure",
      "delay": 5,
      "exactComponent": true,
      "result": "Derivaciones V7–V9 sin elevación del ST en este perfil.",
      "protocolKey": "posterior_ecg",
      "v2ProtocolContext": true
    },
    {
      "id": "g_v2_routine_card_01_neutrophils",
      "label": "Recuento de neutrófilos",
      "aliases": [
        "Recuento de neutrófilos",
        "neutrófilos",
        "recuento de neutrófilos"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "neutrophils",
      "v2ProtocolContext": true,
      "result": "Neutrófilos 75% (8.325/µL).",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_card_01_inr",
      "label": "INR",
      "aliases": [
        "INR",
        "inr",
        "razón internacional normalizada"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "inr",
      "v2ProtocolContext": true,
      "result": "INR 1.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_card_01_aptt",
      "label": "TTPa",
      "aliases": [
        "TTPa",
        "ttpa",
        "aptt",
        "tiempo de tromboplastina parcial activada"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "aptt",
      "v2ProtocolContext": true,
      "result": "TTPa 30 s.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_card_01_coag",
      "label": "Coagulograma",
      "aliases": [
        "Coagulograma",
        "coagulograma",
        "coagulograma urgente",
        "coagulograma urgente e inr",
        "coagulación",
        "perfil de coagulación"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "coag",
      "v2ProtocolContext": true,
      "result": "INR 1; TTPa 30 s.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_card_01_wbc",
      "label": "Recuento de leucocitos",
      "aliases": [
        "Recuento de leucocitos",
        "leucocitos",
        "recuento de leucocitos",
        "recuento leucocitario"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "wbc",
      "v2ProtocolContext": true,
      "result": "Leucocitos 11.100/µL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_card_01_urea",
      "label": "Urea sanguínea",
      "aliases": [
        "Urea sanguínea",
        "urea",
        "uremia"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "urea",
      "v2ProtocolContext": true,
      "result": "Urea 33 mg/dL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_card_01_sodium",
      "label": "Sodio sérico",
      "aliases": [
        "Sodio sérico",
        "sodio",
        "natremia"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "sodium",
      "v2ProtocolContext": true,
      "result": "Sodio 139 mmol/L.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_card_01_abg",
      "label": "Gasometría arterial",
      "aliases": [
        "Gasometría arterial",
        "gasometría",
        "gasometría arterial",
        "gases arteriales"
      ],
      "type": "lab",
      "delay": 10,
      "protocolKey": "abg",
      "v2ProtocolContext": true,
      "result": "Aire ambiente: pH 7,41, PaCO2 36 mmHg, PaO2 72 mmHg, HCO3 22 mmol/L.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_card_01_lactate",
      "label": "Lactato",
      "aliases": [
        "Lactato",
        "lactato",
        "lactato arterial",
        "ácido láctico"
      ],
      "type": "lab",
      "delay": 12,
      "protocolKey": "lactate",
      "v2ProtocolContext": true,
      "result": "Lactato 1,6 mmol/L.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_card_01_gas_lactate",
      "label": "Gasometría arterial + lactato",
      "aliases": [
        "gasometría arterial + lactato",
        "gasometría y lactato",
        "gases arteriales y lactato"
      ],
      "type": "lab",
      "delay": 12,
      "result": "Aire ambiente: pH 7,41, PaCO2 36 mmHg, PaO2 72 mmHg, HCO3 22 mmol/L. Lactato 1,6 mmol/L.",
      "v2ProtocolContext": true,
      "repeatable": true,
      "routinePanelKey": "gas_lactate"
    },
    {
      "id": "ldh",
      "label": "LDH sérica",
      "aliases": [
        "ldh",
        "lactato deshidrogenasa",
        "ldh sérica"
      ],
      "type": "lab",
      "gameHours": 0.5833333333333334,
      "delay": 35,
      "result": "LDH 245 U/L. Valor basal simulado; interpretar según el contexto clínico.",
      "v2ProtocolContext": true
    }
  ],
  "studyPanelCoverage": {
    "g_card01_labs": [
      "g_r9_card_01_hemograma",
      "g_r9_card_01_renal",
      "g_r9_card_01_ionograma"
    ],
    "g_v2_routine_card_01_gas_lactate": [
      "g_v2_routine_card_01_abg",
      "g_v2_routine_card_01_lactate"
    ]
  },
  "studyOrderGroups": {
    "g_card01_labs": [
      "g_r9_card_01_hemograma",
      "g_r9_card_01_renal",
      "g_r9_card_01_ionograma"
    ],
    "g_v2_routine_card_01_gas_lactate": [
      "g_v2_routine_card_01_abg",
      "g_v2_routine_card_01_lactate"
    ]
  },
  "studyGasPanel": {
    "id": "g_v2_routine_card_01_gas_lactate",
    "abg": "g_v2_routine_card_01_abg",
    "lactate": "g_v2_routine_card_01_lactate"
  },
  "eq": {
    "rx_torax": "g_card01_v2_cxr",
    "peri_rx": "g_card01_v2_cxr",
    "v2_protocol_ecg": "g_card01_ecg",
    "v2_protocol_echo": "g_card01_echo",
    "v2_protocol_cxr": "g_card01_v2_cxr",
    "v2_protocol_creatinine": "creatinina",
    "v2_protocol_potassium": "potasio",
    "v2_protocol_magnesium": "magnesio",
    "v2_protocol_cbc": "g_r9_card_01_hemograma",
    "v2_protocol_hb": "g_r9_card_01_hemoglobina",
    "v2_protocol_platelets": "g_r9_card_01_plaquetas",
    "v2_protocol_renal": "g_r9_card_01_renal",
    "v2_protocol_electrolytes": "g_r9_card_01_ionograma",
    "v2_protocol_right_ecg": "g_card01_ecg_right",
    "v2_protocol_posterior_ecg": "g_card01_ecg_posterior",
    "v2_protocol_neutrophils": "g_v2_routine_card_01_neutrophils",
    "v2_protocol_inr": "g_v2_routine_card_01_inr",
    "v2_protocol_aptt": "g_v2_routine_card_01_aptt",
    "v2_protocol_coag": "g_v2_routine_card_01_coag",
    "v2_protocol_wbc": "g_v2_routine_card_01_wbc",
    "v2_protocol_urea": "g_v2_routine_card_01_urea",
    "v2_protocol_sodium": "g_v2_routine_card_01_sodium",
    "v2_protocol_abg": "g_v2_routine_card_01_abg",
    "v2_protocol_lactate": "g_v2_routine_card_01_lactate",
    "gasometria": "g_v2_routine_card_01_gas_lactate"
  }
};
