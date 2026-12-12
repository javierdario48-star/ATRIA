// Extracted study definitions from R10U (SHA-256 372f67773c3918f2edec7f89e322189c424989858d92c7426c03cdbf363582a1).
export default {
  "id": "NEUR-01",
  "studies": [
    {
      "aliases": [
        "glucemia",
        "glucosa capilar",
        "hgt"
      ],
      "delay": 5,
      "id": "g_neur01_glucose",
      "label": "Glucemia capilar urgente",
      "result": "Glucemia capilar 114 mg/dL; no explica el déficit focal.",
      "type": "lab",
      "v2ProtocolContext": true
    },
    {
      "aliases": [
        "tc cerebro",
        "tac cerebro",
        "tc craneo sin contraste",
        "tomografia cerebral"
      ],
      "delay": 6,
      "id": "g_neur01_ct",
      "label": "TC de cerebro sin contraste urgente",
      "result": "Sin hemorragia intracraneal ni lesión expansiva; cambios isquémicos precoces mínimos, ASPECTS 9.",
      "type": "imaging",
      "v2ProtocolContext": true
    },
    {
      "aliases": [
        "angio tc cerebral",
        "angiotc cabeza cuello",
        "angio tac"
      ],
      "delay": 10,
      "id": "g_neur01_cta",
      "label": "Angio-TC de cabeza y cuello",
      "result": "Sin oclusión proximal de gran vaso tratable. No hay disección cervical.",
      "type": "imaging",
      "v2ProtocolContext": true
    },
    {
      "aliases": [
        "hemograma coagulograma",
        "laboratorio acv",
        "plaquetas inr"
      ],
      "delay": 12,
      "id": "g_neur01_labs",
      "label": "Hemograma, coagulación, electrolitos y creatinina",
      "result": "Plaquetas 224.000/µL, INR 1,0, aPTT 29 s, Na 139 mmol/L, creatinina 0,9 mg/dL. Sin contraindicación hematológica identificada.",
      "type": "lab",
      "v2ProtocolContext": true,
      "routinePanelKey": "g_neur01_labs"
    },
    {
      "aliases": [
        "ecg",
        "electrocardiograma"
      ],
      "delay": 5,
      "id": "g_neur01_ecg",
      "label": "ECG de 12 derivaciones",
      "result": "Ritmo sinusal, sin isquemia aguda. Se indica monitorización para fibrilación auricular paroxística.",
      "type": "procedure",
      "protocolKey": "ecg",
      "v2ProtocolContext": true
    },
    {
      "id": "inr",
      "label": "INR",
      "aliases": [
        "inr",
        "razon internacional normalizada"
      ],
      "type": "lab",
      "delay": 12,
      "result": "INR 1,0.",
      "exactComponent": true,
      "protocolKey": "inr",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "coagulograma",
      "label": "Coagulograma",
      "aliases": [
        "coagulograma",
        "coagulograma urgente",
        "coagulograma urgente e inr",
        "coagulacion"
      ],
      "type": "lab",
      "delay": 12,
      "result": "INR 1; TTPa 29 s.",
      "exactComponent": true,
      "protocolKey": "coag",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "creatinina",
      "label": "Creatinina sérica",
      "aliases": [
        "creatinina",
        "creatininemia"
      ],
      "type": "lab",
      "delay": 12,
      "result": "Creatinina 0,9 mg/dL.",
      "exactComponent": true,
      "protocolKey": "creatinine",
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
      "delay": 12,
      "result": "Sodio 139 mmol/L.",
      "exactComponent": true,
      "protocolKey": "sodium",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_neur_01_hemograma",
      "componentId": "hemograma",
      "parentStudyId": "g_neur01_labs",
      "label": "Hemograma",
      "aliases": [
        "hemograma",
        "hemograma completo",
        "biometría hemática",
        "cbc"
      ],
      "type": "lab",
      "delay": 12,
      "result": "Hemoglobina 13,9 g/dL; hematocrito 42%; VCM 90 fL; leucocitos 8.500/µL; neutrófilos 66% (5.610/µL); plaquetas 224.000/µL.",
      "exactComponent": true,
      "protocolKey": "cbc",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_neur_01_plaquetas",
      "componentId": "plaquetas",
      "parentStudyId": "g_neur01_labs",
      "label": "Recuento de plaquetas",
      "aliases": [
        "plaquetas",
        "recuento de plaquetas",
        "recuento plaquetario"
      ],
      "type": "lab",
      "delay": 12,
      "result": "Plaquetas 224.000/µL.",
      "exactComponent": true,
      "protocolKey": "platelets",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_neur_01_ttp_a",
      "componentId": "ttp_a",
      "parentStudyId": "g_neur01_labs",
      "label": "TTPa",
      "aliases": [
        "ttpa",
        "aptt",
        "tiempo de tromboplastina parcial activada"
      ],
      "type": "lab",
      "delay": 12,
      "result": "aPTT 29 s. Resultado basal documentado. Los demás parámetros no están cuantificados; no presupone normalidad ni una nueva medición evolutiva.",
      "exactComponent": true,
      "protocolKey": "aptt",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_neur_01_renal",
      "componentId": "renal",
      "parentStudyId": "g_neur01_labs",
      "label": "Función renal",
      "aliases": [
        "función renal",
        "perfil renal"
      ],
      "type": "lab",
      "delay": 12,
      "result": "Urea 32 mg/dL; creatinina 0,9 mg/dL.",
      "exactComponent": true,
      "protocolKey": "renal",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_neur_01_ionograma",
      "componentId": "ionograma",
      "parentStudyId": "g_neur01_labs",
      "label": "Ionograma",
      "aliases": [
        "ionograma",
        "electrolitos",
        "electrolitos séricos"
      ],
      "type": "lab",
      "delay": 12,
      "result": "Sodio 139 mmol/L; potasio 4,1 mmol/L; magnesio 2 mg/dL.",
      "exactComponent": true,
      "protocolKey": "electrolytes",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_v2_cxr_neur_01",
      "protocolKey": "cxr",
      "label": "Radiografía de tórax",
      "aliases": [
        "radiografía de tórax",
        "radiografía torácica",
        "radiografía tórax",
        "rx tórax",
        "rx de tórax",
        "placa de tórax"
      ],
      "type": "imaging",
      "delay": 7,
      "result": "Sin infiltrados pulmonares ni derrame pleural en la presentación basal modelada.",
      "repeatable": true,
      "dynamic": "chest-baseline",
      "chestAcquisition": {
        "kind": "baseline",
        "episodes": [
          "neur01_aspiration"
        ]
      },
      "v2ProtocolContext": true
    },
    {
      "id": "g_v2_routine_neur_01_neutrophils",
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
      "result": "Neutrófilos 66% (5.610/µL).",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_neur_01_magnesium",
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
      "id": "g_v2_routine_neur_01_hb",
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
      "result": "Hemoglobina 13,9 g/dL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_neur_01_wbc",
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
      "result": "Leucocitos 8.500/µL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_neur_01_urea",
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
      "result": "Urea 32 mg/dL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_neur_01_potassium",
      "label": "Potasio sérico",
      "aliases": [
        "Potasio sérico",
        "potasio",
        "kalemia",
        "potasemia"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "potassium",
      "v2ProtocolContext": true,
      "result": "Potasio 4,1 mmol/L.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_neur_01_abg",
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
      "result": "Aire ambiente: pH 7,41, PaCO2 37 mmHg, PaO2 84 mmHg, HCO3 23 mmol/L.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_neur_01_lactate",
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
      "result": "Lactato 1,2 mmol/L.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_neur_01_gas_lactate",
      "label": "Gasometría arterial + lactato",
      "aliases": [
        "gasometría arterial + lactato",
        "gasometría y lactato",
        "gases arteriales y lactato"
      ],
      "type": "lab",
      "delay": 12,
      "result": "Aire ambiente: pH 7,41, PaCO2 37 mmHg, PaO2 84 mmHg, HCO3 23 mmol/L. Lactato 1,2 mmol/L.",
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
      "result": "LDH 200 U/L. Valor basal simulado; interpretar según el contexto clínico.",
      "v2ProtocolContext": true
    }
  ],
  "studyPanelCoverage": {
    "g_neur01_labs": [
      "g_r9_neur_01_hemograma",
      "coagulograma",
      "g_r9_neur_01_ionograma",
      "g_r9_neur_01_renal"
    ],
    "g_v2_routine_neur_01_gas_lactate": [
      "g_v2_routine_neur_01_abg",
      "g_v2_routine_neur_01_lactate"
    ]
  },
  "studyOrderGroups": {
    "g_neur01_labs": [
      "g_r9_neur_01_hemograma",
      "coagulograma",
      "g_r9_neur_01_ionograma",
      "g_r9_neur_01_renal"
    ],
    "g_v2_routine_neur_01_gas_lactate": [
      "g_v2_routine_neur_01_abg",
      "g_v2_routine_neur_01_lactate"
    ]
  },
  "studyGasPanel": {
    "id": "g_v2_routine_neur_01_gas_lactate",
    "abg": "g_v2_routine_neur_01_abg",
    "lactate": "g_v2_routine_neur_01_lactate"
  },
  "eq": {
    "v2_protocol_ecg": "g_neur01_ecg",
    "v2_protocol_inr": "inr",
    "v2_protocol_coag": "coagulograma",
    "v2_protocol_creatinine": "creatinina",
    "v2_protocol_sodium": "sodio",
    "v2_protocol_cbc": "g_r9_neur_01_hemograma",
    "v2_protocol_platelets": "g_r9_neur_01_plaquetas",
    "v2_protocol_aptt": "g_r9_neur_01_ttp_a",
    "v2_protocol_renal": "g_r9_neur_01_renal",
    "v2_protocol_electrolytes": "g_r9_neur_01_ionograma",
    "rx_torax": "g_v2_cxr_neur_01",
    "peri_rx": "g_v2_cxr_neur_01",
    "v2_protocol_cxr": "g_v2_cxr_neur_01",
    "v2_protocol_neutrophils": "g_v2_routine_neur_01_neutrophils",
    "v2_protocol_magnesium": "g_v2_routine_neur_01_magnesium",
    "v2_protocol_hb": "g_v2_routine_neur_01_hb",
    "v2_protocol_wbc": "g_v2_routine_neur_01_wbc",
    "v2_protocol_urea": "g_v2_routine_neur_01_urea",
    "v2_protocol_potassium": "g_v2_routine_neur_01_potassium",
    "v2_protocol_abg": "g_v2_routine_neur_01_abg",
    "v2_protocol_lactate": "g_v2_routine_neur_01_lactate",
    "gasometria": "g_v2_routine_neur_01_gas_lactate"
  }
};
