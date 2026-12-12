// Extracted study definitions from R10U (SHA-256 372f67773c3918f2edec7f89e322189c424989858d92c7426c03cdbf363582a1).
export default {
  "id": "RESP-04",
  "studies": [
    {
      "aliases": [
        "pef",
        "pico flujo",
        "flujo espiratorio pico",
        "peak flow"
      ],
      "delay": 5,
      "dynamic": true,
      "id": "g_resp04_pef",
      "label": "Flujo espiratorio pico",
      "repeatable": true,
      "result": "PEF130l/min, aproximadamente28% de su mejor valor; medición breve si puede colaborar, sin demorar tratamiento.",
      "type": "procedure",
      "v2ProtocolContext": true
    },
    {
      "aliases": [
        "gasometria",
        "gases arteriales",
        "gasometría arterial"
      ],
      "delay": 5,
      "dynamic": true,
      "id": "g_resp04_gas",
      "label": "Gasometría arterial",
      "repeatable": true,
      "result": "Aire ambiente: pH7,35, PaCO2 42mmHg y PaO2 51mmHg. CO2 normal-alto en crisis grave: dato de alarma por fatiga.",
      "type": "lab",
      "protocolKey": "abg",
      "v2ProtocolContext": true
    },
    {
      "aliases": [
        "ionograma",
        "potasio",
        "funcion renal"
      ],
      "delay": 8,
      "id": "g_resp04_labs",
      "label": "Ionograma y función renal",
      "result": "Potasio3,5mmol/l, magnesio1,8mg/dl, creatinina0,8mg/dl; sin alteraciones metabólicas mayores.",
      "type": "lab",
      "v2ProtocolContext": true,
      "routinePanelKey": "g_resp04_labs"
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
        "rx torax"
      ],
      "delay": 8,
      "id": "g_resp04_cxr",
      "label": "Radiografía de tórax",
      "result": "Hiperinsuflación sin consolidación ni neumotórax. No es estudio rutinario ni debe demorar el rescate.",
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
      "id": "creatinina",
      "label": "Creatinina sérica",
      "aliases": [
        "creatinina",
        "creatininemia"
      ],
      "type": "lab",
      "delay": 8,
      "result": "Creatinina 0,8 mg/dL.",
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
      "delay": 8,
      "result": "Potasio 3,5 mmol/L.",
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
      "delay": 8,
      "result": "Magnesio 1,8 mg/dL.",
      "exactComponent": true,
      "protocolKey": "magnesium",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_resp_04_renal",
      "componentId": "renal",
      "parentStudyId": "g_resp04_labs",
      "label": "Función renal",
      "aliases": [
        "función renal",
        "perfil renal"
      ],
      "type": "lab",
      "delay": 8,
      "result": "Urea 29 mg/dL; creatinina 0,8 mg/dL.",
      "exactComponent": true,
      "protocolKey": "renal",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_resp_04_ionograma",
      "componentId": "ionograma",
      "parentStudyId": "g_resp04_labs",
      "label": "Ionograma",
      "aliases": [
        "ionograma",
        "electrolitos",
        "electrolitos séricos"
      ],
      "type": "lab",
      "delay": 8,
      "result": "Sodio 139 mmol/L; potasio 3,5 mmol/L; magnesio 1,8 mg/dL.",
      "exactComponent": true,
      "protocolKey": "electrolytes",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_04_neutrophils",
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
      "result": "Neutrófilos 73% (7.154/µL).",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_04_inr",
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
      "id": "g_v2_routine_resp_04_aptt",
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
      "result": "TTPa 29 s.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_04_coag",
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
      "result": "INR 1; TTPa 29 s.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_04_hb",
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
      "result": "Hemoglobina 14,1 g/dL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_04_wbc",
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
      "result": "Leucocitos 9.800/µL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_04_platelets",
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
      "result": "Plaquetas 252.000/µL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_04_cbc",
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
      "result": "Hemoglobina 14,1 g/dL; hematocrito 42%; VCM 88 fL; leucocitos 9.800/µL; neutrófilos 73% (7.154/µL); plaquetas 252.000/µL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_04_urea",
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
      "result": "Urea 29 mg/dL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_04_sodium",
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
      "id": "g_v2_routine_resp_04_lactate",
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
      "result": "Lactato 2,1 mmol/L.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_04_gas_lactate",
      "label": "Gasometría arterial + lactato",
      "aliases": [
        "gasometría arterial + lactato",
        "gasometría y lactato",
        "gases arteriales y lactato"
      ],
      "type": "lab",
      "delay": 12,
      "result": "Aire ambiente: pH7,35, PaCO2 42mmHg y PaO2 51mmHg. CO2 normal-alto en crisis grave: dato de alarma por fatiga. Lactato 2,1 mmol/L.",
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
      "result": "LDH 190 U/L. Valor basal simulado; interpretar según el contexto clínico.",
      "v2ProtocolContext": true
    }
  ],
  "studyPanelCoverage": {
    "g_resp04_labs": [
      "g_r9_resp_04_ionograma",
      "g_r9_resp_04_renal"
    ],
    "g_v2_routine_resp_04_gas_lactate": [
      "g_resp04_gas",
      "g_v2_routine_resp_04_lactate"
    ]
  },
  "studyOrderGroups": {
    "g_resp04_labs": [
      "g_r9_resp_04_ionograma",
      "g_r9_resp_04_renal"
    ],
    "g_v2_routine_resp_04_gas_lactate": [
      "g_resp04_gas",
      "g_v2_routine_resp_04_lactate"
    ]
  },
  "studyGasPanel": {
    "id": "g_v2_routine_resp_04_gas_lactate",
    "abg": "g_resp04_gas",
    "lactate": "g_v2_routine_resp_04_lactate"
  },
  "eq": {
    "rx_torax": "g_resp04_cxr",
    "peri_rx": "g_resp04_cxr",
    "gasometria": "g_resp04_gas",
    "v2_protocol_abg": "g_resp04_gas",
    "v2_protocol_cxr": "g_resp04_cxr",
    "v2_protocol_creatinine": "creatinina",
    "v2_protocol_potassium": "potasio",
    "v2_protocol_magnesium": "magnesio",
    "v2_protocol_renal": "g_r9_resp_04_renal",
    "v2_protocol_electrolytes": "g_r9_resp_04_ionograma",
    "v2_protocol_neutrophils": "g_v2_routine_resp_04_neutrophils",
    "v2_protocol_inr": "g_v2_routine_resp_04_inr",
    "v2_protocol_aptt": "g_v2_routine_resp_04_aptt",
    "v2_protocol_coag": "g_v2_routine_resp_04_coag",
    "v2_protocol_hb": "g_v2_routine_resp_04_hb",
    "v2_protocol_wbc": "g_v2_routine_resp_04_wbc",
    "v2_protocol_platelets": "g_v2_routine_resp_04_platelets",
    "v2_protocol_cbc": "g_v2_routine_resp_04_cbc",
    "v2_protocol_urea": "g_v2_routine_resp_04_urea",
    "v2_protocol_sodium": "g_v2_routine_resp_04_sodium",
    "v2_protocol_lactate": "g_v2_routine_resp_04_lactate"
  }
};
