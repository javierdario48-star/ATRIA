// Extracted study definitions from R10U (SHA-256 372f67773c3918f2edec7f89e322189c424989858d92c7426c03cdbf363582a1).
export default {
  "id": "CARD-03",
  "studies": [
    {
      "aliases": [
        "ecg",
        "electrocardiograma"
      ],
      "delay": 5,
      "dynamic": "cardiac-rhythm",
      "id": "g_card03_ecg",
      "label": "ECG de 12 derivaciones",
      "repeatable": true,
      "result": "Taquicardia sinusal y signos de hipertrofia ventricular izquierda; sin elevación del ST.",
      "type": "procedure",
      "protocolKey": "ecg",
      "v2ProtocolContext": true
    },
    {
      "aliases": [
        "ecografia pulmonar",
        "ecografia cardiopulmonar",
        "pocus",
        "eco cardiaco"
      ],
      "delay": 5,
      "id": "g_card03_lungus",
      "label": "Ecografía pulmonar y cardíaca a pie de cama",
      "result": "Líneas B difusas bilaterales, pequeños derrames pleurales y disfunción sistólica izquierda conocida; sin dilatación aguda de VD ni derrame pericárdico.",
      "type": "imaging",
      "protocolKey": "cardiopulmonary_us",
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
        "rx de torax",
        "placa de torax"
      ],
      "delay": 10,
      "id": "g_card03_xray",
      "label": "Radiografía de tórax",
      "result": "Redistribución vascular, edema intersticioalveolar bilateral y pequeños derrames; cardiomegalia, sin consolidación focal.",
      "type": "imaging",
      "protocolKey": "cxr",
      "v2ProtocolContext": true,
      "repeatable": true,
      "dynamic": "chest-baseline",
      "chestAcquisition": {
        "kind": "baseline",
        "episodes": []
      }
    },
    {
      "aliases": [
        "laboratorio",
        "creatinina y electrolitos",
        "gasometria"
      ],
      "delay": 10,
      "id": "g_card03_labs",
      "label": "Función renal, electrolitos y gasometría",
      "repeatable": true,
      "result": "Creatinina 1.1 mg/dL, K 4.2 mmol/L, Na 138 mmol/L; pH 7.33, PaCO2 44 mmHg, PaO2 54 mmHg en aire ambiente. NT-proBNP 4800 pg/mL.",
      "type": "lab",
      "v2ProtocolContext": true,
      "routinePanelKey": "g_card03_labs"
    },
    {
      "id": "g_card03_echo_component",
      "label": "Ecocardiograma a pie de cama",
      "aliases": [
        "ecocardiograma",
        "ecocardiograma a pie de cama",
        "ecocardiografia cardiaca"
      ],
      "type": "imaging",
      "delay": 5,
      "result": "Disfunción sistólica izquierda conocida (FEVI previa 35%); sin dilatación aguda de VD ni derrame pericárdico. No evalúa líneas B pulmonares.",
      "protocolKey": "echo",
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
      "result": "Creatinina 1,1 mg/dL.",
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
      "result": "Potasio 4,2 mmol/L.",
      "exactComponent": true,
      "protocolKey": "potassium",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "sodio",
      "label": "Sodio sérico",
      "aliases": [
        "sodio",
        "natremia"
      ],
      "type": "lab",
      "delay": 10,
      "result": "Sodio 138 mmol/L.",
      "exactComponent": true,
      "protocolKey": "sodium",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_card_03_renal",
      "componentId": "renal",
      "parentStudyId": "g_card03_labs",
      "label": "Función renal",
      "aliases": [
        "función renal",
        "perfil renal"
      ],
      "type": "lab",
      "delay": 10,
      "result": "Urea 46 mg/dL; creatinina 1,1 mg/dL.",
      "exactComponent": true,
      "protocolKey": "renal",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_card_03_ionograma",
      "componentId": "ionograma",
      "parentStudyId": "g_card03_labs",
      "label": "Ionograma",
      "aliases": [
        "ionograma",
        "electrolitos",
        "electrolitos séricos"
      ],
      "type": "lab",
      "delay": 10,
      "result": "Sodio 138 mmol/L; potasio 4,2 mmol/L; magnesio 2 mg/dL.",
      "exactComponent": true,
      "protocolKey": "electrolytes",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_card_03_nt_probnp",
      "componentId": "nt_probnp",
      "parentStudyId": "g_card03_labs",
      "label": "NT-proBNP",
      "aliases": [
        "nt-probnp",
        "nt probnp"
      ],
      "type": "lab",
      "delay": 10,
      "result": "NT-proBNP 4800 pg/mL. Resultado basal documentado. Los demás parámetros no están cuantificados; no presupone normalidad ni una nueva medición evolutiva.",
      "exactComponent": true,
      "protocolKey": "ntprobnp",
      "v2ProtocolContext": true
    },
    {
      "id": "g_v2_part_g_card03_lungus_lung_us",
      "protocolKey": "lung_us",
      "parentProtocolId": "g_card03_lungus",
      "label": "Ecografía pulmonar",
      "aliases": [
        "Ecografía pulmonar",
        "ecografía pulmonar",
        "pocus pulmonar",
        "ecografía de tórax"
      ],
      "type": "imaging",
      "delay": 5,
      "result": "Líneas B difusas bilaterales y pequeños derrames pleurales. No informa función cardíaca.",
      "exactComponent": true,
      "v2ProtocolContext": true
    },
    {
      "id": "g_v2_routine_card_03_neutrophils",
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
      "result": "Neutrófilos 70% (6.720/µL).",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_card_03_magnesium",
      "label": "Magnesio sérico",
      "aliases": [
        "Magnesio sérico",
        "magnesio sérico",
        "magnesemia"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "magnesium",
      "v2ProtocolContext": true,
      "result": "Magnesio 2 mg/dL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_card_03_inr",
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
      "id": "g_v2_routine_card_03_aptt",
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
      "id": "g_v2_routine_card_03_coag",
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
      "id": "g_v2_routine_card_03_hb",
      "label": "Hemoglobina",
      "aliases": [
        "Hemoglobina",
        "hemoglobina",
        "hb"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "hb",
      "v2ProtocolContext": true,
      "result": "Hemoglobina 13,2 g/dL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_card_03_wbc",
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
      "result": "Leucocitos 9.600/µL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_card_03_platelets",
      "label": "Recuento de plaquetas",
      "aliases": [
        "Recuento de plaquetas",
        "plaquetas",
        "recuento de plaquetas",
        "recuento plaquetario"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "platelets",
      "v2ProtocolContext": true,
      "result": "Plaquetas 236.000/µL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_card_03_cbc",
      "label": "Hemograma",
      "aliases": [
        "Hemograma",
        "hemograma",
        "hemograma completo",
        "biometría hemática",
        "cbc"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "cbc",
      "v2ProtocolContext": true,
      "result": "Hemoglobina 13,2 g/dL; hematocrito 40%; VCM 90 fL; leucocitos 9.600/µL; neutrófilos 70% (6.720/µL); plaquetas 236.000/µL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_card_03_urea",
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
      "result": "Urea 46 mg/dL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_card_03_abg",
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
      "result": "Aire ambiente: pH 7,33, PaCO2 44 mmHg, PaO2 54 mmHg, HCO3 22 mmol/L.",
      "repeatable": true,
      "dynamic": true
    },
    {
      "id": "g_v2_routine_card_03_lactate",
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
      "result": "Lactato 1,9 mmol/L.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_card_03_gas_lactate",
      "label": "Gasometría arterial + lactato",
      "aliases": [
        "gasometría arterial + lactato",
        "gasometría y lactato",
        "gases arteriales y lactato"
      ],
      "type": "lab",
      "delay": 12,
      "result": "Aire ambiente: pH 7,33, PaCO2 44 mmHg, PaO2 54 mmHg, HCO3 22 mmol/L. Lactato 1,9 mmol/L.",
      "v2ProtocolContext": true,
      "repeatable": true,
      "dynamic": true,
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
      "result": "LDH 225 U/L. Valor basal simulado; interpretar según el contexto clínico.",
      "v2ProtocolContext": true
    }
  ],
  "studyPanelCoverage": {
    "g_card03_labs": [
      "g_r9_card_03_renal",
      "g_r9_card_03_ionograma",
      "g_v2_routine_card_03_abg"
    ],
    "g_v2_routine_card_03_gas_lactate": [
      "g_v2_routine_card_03_abg",
      "g_v2_routine_card_03_lactate"
    ],
    "g_card03_lungus": [
      "g_card03_echo_component",
      "g_v2_part_g_card03_lungus_lung_us"
    ]
  },
  "studyOrderGroups": {
    "g_card03_labs": [
      "g_r9_card_03_renal",
      "g_r9_card_03_ionograma",
      "g_v2_routine_card_03_abg"
    ],
    "g_v2_routine_card_03_gas_lactate": [
      "g_v2_routine_card_03_abg",
      "g_v2_routine_card_03_lactate"
    ],
    "g_card03_lungus": [
      "g_card03_echo_component",
      "g_v2_part_g_card03_lungus_lung_us"
    ]
  },
  "studyGasPanel": {
    "id": "g_v2_routine_card_03_gas_lactate",
    "abg": "g_v2_routine_card_03_abg",
    "lactate": "g_v2_routine_card_03_lactate"
  },
  "eq": {
    "rx_torax": "g_card03_xray",
    "peri_rx": "g_card03_xray",
    "v2_protocol_ecg": "g_card03_ecg",
    "v2_protocol_cardiopulmonary_us": "g_card03_lungus",
    "v2_protocol_cxr": "g_card03_xray",
    "v2_protocol_echo": "g_card03_echo_component",
    "v2_protocol_creatinine": "creatinina",
    "v2_protocol_potassium": "potasio",
    "v2_protocol_sodium": "sodio",
    "v2_protocol_renal": "g_r9_card_03_renal",
    "v2_protocol_electrolytes": "g_r9_card_03_ionograma",
    "v2_protocol_ntprobnp": "g_r9_card_03_nt_probnp",
    "v2_protocol_lung_us": "g_v2_part_g_card03_lungus_lung_us",
    "v2_protocol_neutrophils": "g_v2_routine_card_03_neutrophils",
    "v2_protocol_magnesium": "g_v2_routine_card_03_magnesium",
    "v2_protocol_inr": "g_v2_routine_card_03_inr",
    "v2_protocol_aptt": "g_v2_routine_card_03_aptt",
    "v2_protocol_coag": "g_v2_routine_card_03_coag",
    "v2_protocol_hb": "g_v2_routine_card_03_hb",
    "v2_protocol_wbc": "g_v2_routine_card_03_wbc",
    "v2_protocol_platelets": "g_v2_routine_card_03_platelets",
    "v2_protocol_cbc": "g_v2_routine_card_03_cbc",
    "v2_protocol_urea": "g_v2_routine_card_03_urea",
    "v2_protocol_abg": "g_v2_routine_card_03_abg",
    "v2_protocol_lactate": "g_v2_routine_card_03_lactate",
    "gasometria": "g_v2_routine_card_03_gas_lactate"
  }
};
