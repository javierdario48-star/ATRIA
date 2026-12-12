// Extracted study definitions from R10U (SHA-256 372f67773c3918f2edec7f89e322189c424989858d92c7426c03cdbf363582a1).
export default {
  "id": "VARIX-001",
  "studies": [
    {
      "aliases": [
        "hemograma y coagulograma",
        "g varix cbc"
      ],
      "delay": 35,
      "id": "g_varix_cbc",
      "label": "Hemograma y coagulograma",
      "result": "Hb 7,2 g/dL; INR 1,8; plaquetas 78.000.",
      "type": "lab",
      "v2ProtocolContext": true,
      "routinePanelKey": "g_varix_cbc"
    },
    {
      "aliases": [
        "grupo y compatibilidad",
        "g varix group"
      ],
      "delay": 40,
      "id": "g_varix_group",
      "label": "Grupo y compatibilidad",
      "result": "Grupo y pruebas cruzadas disponibles.",
      "type": "lab",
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
      "delay": 35,
      "result": "INR 1,8.",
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
      "delay": 35,
      "result": "INR 1,8; TTPa 39 s.",
      "exactComponent": true,
      "protocolKey": "coag",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_varix_001_hemograma",
      "componentId": "hemograma",
      "parentStudyId": "g_varix_cbc",
      "label": "Hemograma",
      "aliases": [
        "hemograma",
        "hemograma completo",
        "biometría hemática",
        "cbc"
      ],
      "type": "lab",
      "delay": 35,
      "result": "Hemoglobina 7,2 g/dL; hematocrito 22%; VCM 93 fL; leucocitos 10.400/µL; neutrófilos 78% (8.112/µL); plaquetas 78.000/µL.",
      "exactComponent": true,
      "protocolKey": "cbc",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_varix_001_hemoglobina",
      "componentId": "hemoglobina",
      "parentStudyId": "g_varix_cbc",
      "label": "Hemoglobina",
      "aliases": [
        "hemoglobina",
        "hb"
      ],
      "type": "lab",
      "delay": 35,
      "result": "Hemoglobina 7,2 g/dL.",
      "exactComponent": true,
      "protocolKey": "hb",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_varix_001_plaquetas",
      "componentId": "plaquetas",
      "parentStudyId": "g_varix_cbc",
      "label": "Recuento de plaquetas",
      "aliases": [
        "plaquetas",
        "recuento de plaquetas",
        "recuento plaquetario"
      ],
      "type": "lab",
      "delay": 35,
      "result": "Plaquetas 78.000/µL.",
      "exactComponent": true,
      "protocolKey": "platelets",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_v2_cxr_varix_001",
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
      "result": "Campos pulmonares sin consolidación, edema ni derrame pleural en la presentación basal modelada.",
      "repeatable": true,
      "dynamic": "chest-baseline",
      "chestAcquisition": {
        "kind": "baseline",
        "episodes": []
      },
      "v2ProtocolContext": true
    },
    {
      "id": "g_v2_routine_varix_001_neutrophils",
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
      "result": "Neutrófilos 78% (8.112/µL).",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_varix_001_magnesium",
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
      "result": "Magnesio 1,8 mg/dL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_varix_001_aptt",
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
      "result": "TTPa 39 s.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_varix_001_wbc",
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
      "result": "Leucocitos 10.400/µL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_varix_001_creatinine",
      "label": "Creatinina sérica",
      "aliases": [
        "Creatinina sérica",
        "creatinina",
        "creatininemia"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "creatinine",
      "v2ProtocolContext": true,
      "result": "Creatinina 1,2 mg/dL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_varix_001_urea",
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
      "result": "Urea 64 mg/dL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_varix_001_renal",
      "label": "Función renal",
      "aliases": [
        "Función renal",
        "función renal",
        "perfil renal"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "renal",
      "v2ProtocolContext": true,
      "result": "Urea 64 mg/dL; creatinina 1,2 mg/dL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_varix_001_sodium",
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
      "result": "Sodio 134 mmol/L.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_varix_001_potassium",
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
      "result": "Potasio 4,2 mmol/L.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_varix_001_electrolytes",
      "label": "Ionograma",
      "aliases": [
        "Ionograma",
        "ionograma",
        "electrolitos",
        "electrolitos séricos"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "electrolytes",
      "v2ProtocolContext": true,
      "result": "Sodio 134 mmol/L; potasio 4,2 mmol/L; magnesio 1,8 mg/dL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_varix_001_abg",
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
      "result": "Aire ambiente: pH 7,31, PaCO2 32 mmHg, PaO2 73 mmHg, HCO3 16 mmol/L.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_varix_001_lactate",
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
      "result": "Lactato 4 mmol/L.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_varix_001_gas_lactate",
      "label": "Gasometría arterial + lactato",
      "aliases": [
        "gasometría arterial + lactato",
        "gasometría y lactato",
        "gases arteriales y lactato"
      ],
      "type": "lab",
      "delay": 12,
      "result": "Aire ambiente: pH 7,31, PaCO2 32 mmHg, PaO2 73 mmHg, HCO3 16 mmol/L. Lactato 4 mmol/L.",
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
      "result": "LDH 210 U/L. Valor basal simulado; interpretar según el contexto clínico.",
      "v2ProtocolContext": true
    }
  ],
  "studyPanelCoverage": {
    "g_varix_cbc": [
      "g_r9_varix_001_hemograma",
      "coagulograma"
    ],
    "g_v2_routine_varix_001_gas_lactate": [
      "g_v2_routine_varix_001_abg",
      "g_v2_routine_varix_001_lactate"
    ]
  },
  "studyOrderGroups": {
    "g_varix_cbc": [
      "g_r9_varix_001_hemograma",
      "coagulograma"
    ],
    "g_v2_routine_varix_001_gas_lactate": [
      "g_v2_routine_varix_001_abg",
      "g_v2_routine_varix_001_lactate"
    ]
  },
  "studyGasPanel": {
    "id": "g_v2_routine_varix_001_gas_lactate",
    "abg": "g_v2_routine_varix_001_abg",
    "lactate": "g_v2_routine_varix_001_lactate"
  },
  "eq": {
    "v2_protocol_inr": "inr",
    "v2_protocol_coag": "coagulograma",
    "v2_protocol_cbc": "g_r9_varix_001_hemograma",
    "v2_protocol_hb": "g_r9_varix_001_hemoglobina",
    "v2_protocol_platelets": "g_r9_varix_001_plaquetas",
    "rx_torax": "g_v2_cxr_varix_001",
    "peri_rx": "g_v2_cxr_varix_001",
    "v2_protocol_cxr": "g_v2_cxr_varix_001",
    "v2_protocol_neutrophils": "g_v2_routine_varix_001_neutrophils",
    "v2_protocol_magnesium": "g_v2_routine_varix_001_magnesium",
    "v2_protocol_aptt": "g_v2_routine_varix_001_aptt",
    "v2_protocol_wbc": "g_v2_routine_varix_001_wbc",
    "v2_protocol_creatinine": "g_v2_routine_varix_001_creatinine",
    "v2_protocol_urea": "g_v2_routine_varix_001_urea",
    "v2_protocol_renal": "g_v2_routine_varix_001_renal",
    "v2_protocol_sodium": "g_v2_routine_varix_001_sodium",
    "v2_protocol_potassium": "g_v2_routine_varix_001_potassium",
    "v2_protocol_electrolytes": "g_v2_routine_varix_001_electrolytes",
    "v2_protocol_abg": "g_v2_routine_varix_001_abg",
    "v2_protocol_lactate": "g_v2_routine_varix_001_lactate",
    "gasometria": "g_v2_routine_varix_001_gas_lactate"
  }
};
