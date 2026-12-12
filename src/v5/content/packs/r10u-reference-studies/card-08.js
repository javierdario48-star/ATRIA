// Extracted study definitions from R10U (SHA-256 372f67773c3918f2edec7f89e322189c424989858d92c7426c03cdbf363582a1).
export default {
  "id": "CARD-08",
  "studies": [
    {
      "aliases": [
        "angio tc de aorta",
        "angiotomografia de aorta",
        "angio tc aortica",
        "tc de aorta"
      ],
      "delay": 15,
      "id": "g_card08_cta",
      "label": "Angio-TC de aorta toracoabdominal urgente",
      "result": "Flap de disección desde raíz/aorta ascendente hasta aorta descendente proximal: Stanford A. Sin rotura libre visible; ramas supraaórticas permeables, sin hemopericardio importante.",
      "type": "imaging",
      "v2ProtocolContext": true
    },
    {
      "aliases": [
        "ecocardiograma transesofagico",
        "ete",
        "eco transesofagico"
      ],
      "delay": 10,
      "id": "g_card08_tee",
      "label": "Ecocardiograma transesofágico urgente",
      "result": "Flap en aorta ascendente, insuficiencia aórtica leve, sin derrame con taponamiento. Alternativa junto a la cama si traslado a TC resulta inseguro.",
      "type": "imaging",
      "v2ProtocolContext": true
    },
    {
      "aliases": [
        "ecg",
        "electrocardiograma"
      ],
      "delay": 5,
      "dynamic": "cardiac-rhythm",
      "id": "g_card08_ecg",
      "label": "ECG de 12 derivaciones",
      "repeatable": true,
      "result": "Taquicardia sinusal y cambios inespecíficos; no descarta disección ni justifica anticoagulación.",
      "type": "procedure",
      "protocolKey": "ecg",
      "v2ProtocolContext": true
    },
    {
      "aliases": [
        "laboratorio disección",
        "panel de disección con reserva"
      ],
      "delay": 10,
      "id": "g_card08_labs",
      "label": "Hemograma, función renal, coagulación y reserva",
      "result": "Hb 13.0 g/dL, plaquetas 240000/mm³, INR 1.0, creatinina 1.0 mg/dL; grupo y reserva solicitados. No esperar dímero D para confirmar una sospecha de alto riesgo.",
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
      "delay": 10,
      "result": "INR 1.0.",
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
      "delay": 10,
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
      "delay": 10,
      "result": "Creatinina 1 mg/dL.",
      "exactComponent": true,
      "protocolKey": "creatinine",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_card_08_hemograma",
      "componentId": "hemograma",
      "parentStudyId": "g_card08_labs",
      "label": "Hemograma",
      "aliases": [
        "hemograma",
        "hemograma completo",
        "biometría hemática",
        "cbc"
      ],
      "type": "lab",
      "delay": 10,
      "result": "Hemoglobina 13 g/dL; hematocrito 39%; VCM 89 fL; leucocitos 10.900/µL; neutrófilos 73% (7.957/µL); plaquetas 240.000/µL.",
      "exactComponent": true,
      "protocolKey": "cbc",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_card_08_hemoglobina",
      "componentId": "hemoglobina",
      "parentStudyId": "g_card08_labs",
      "label": "Hemoglobina",
      "aliases": [
        "hemoglobina",
        "hb"
      ],
      "type": "lab",
      "delay": 10,
      "result": "Hemoglobina 13 g/dL.",
      "exactComponent": true,
      "protocolKey": "hb",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_card_08_plaquetas",
      "componentId": "plaquetas",
      "parentStudyId": "g_card08_labs",
      "label": "Recuento de plaquetas",
      "aliases": [
        "plaquetas",
        "recuento de plaquetas",
        "recuento plaquetario"
      ],
      "type": "lab",
      "delay": 10,
      "result": "Plaquetas 240.000/µL.",
      "exactComponent": true,
      "protocolKey": "platelets",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_card_08_renal",
      "componentId": "renal",
      "parentStudyId": "g_card08_labs",
      "label": "Función renal",
      "aliases": [
        "función renal",
        "perfil renal"
      ],
      "type": "lab",
      "delay": 10,
      "result": "Urea 35 mg/dL; creatinina 1 mg/dL.",
      "exactComponent": true,
      "protocolKey": "renal",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_v2_cxr_card_08",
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
      "result": "Sin ensanchamiento mediastínico evidente ni derrame pleural en la radiografía basal modelada. Una radiografía normal no excluye disección aórtica.",
      "repeatable": true,
      "dynamic": "chest-baseline",
      "chestAcquisition": {
        "kind": "baseline",
        "episodes": [
          "card08-aortic-leak"
        ]
      },
      "v2ProtocolContext": true
    },
    {
      "id": "g_v2_routine_card_08_neutrophils",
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
      "result": "Neutrófilos 73% (7.957/µL).",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_card_08_magnesium",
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
      "id": "g_v2_routine_card_08_aptt",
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
      "id": "g_v2_routine_card_08_wbc",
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
      "result": "Leucocitos 10.900/µL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_card_08_urea",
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
      "result": "Urea 35 mg/dL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_card_08_sodium",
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
      "id": "g_v2_routine_card_08_potassium",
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
      "id": "g_v2_routine_card_08_electrolytes",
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
      "result": "Sodio 139 mmol/L; potasio 4,1 mmol/L; magnesio 2 mg/dL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_card_08_abg",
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
      "result": "Aire ambiente: pH 7,42, PaCO2 35 mmHg, PaO2 80 mmHg, HCO3 22 mmol/L.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_card_08_lactate",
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
      "result": "Lactato 1,7 mmol/L.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_card_08_gas_lactate",
      "label": "Gasometría arterial + lactato",
      "aliases": [
        "gasometría arterial + lactato",
        "gasometría y lactato",
        "gases arteriales y lactato"
      ],
      "type": "lab",
      "delay": 12,
      "result": "Aire ambiente: pH 7,42, PaCO2 35 mmHg, PaO2 80 mmHg, HCO3 22 mmol/L. Lactato 1,7 mmol/L.",
      "v2ProtocolContext": true,
      "repeatable": true,
      "routinePanelKey": "gas_lactate"
    },
    {
      "id": "g_card08_blood_reservation_request",
      "label": "Solicitud de reserva de sangre",
      "aliases": [
        "reserva de sangre",
        "solicitar reserva de sangre",
        "reserva sanguínea"
      ],
      "type": "lab",
      "delay": 10,
      "result": "Banco de sangre: solicitud de reserva registrada. Disponibilidad de unidades y compatibilidad todavía no confirmadas.",
      "v2ProtocolContext": true,
      "administrativeRequest": true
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
      "result": "LDH 250 U/L. Valor basal simulado; interpretar según el contexto clínico.",
      "v2ProtocolContext": true
    }
  ],
  "studyPanelCoverage": {
    "g_v2_routine_card_08_gas_lactate": [
      "g_v2_routine_card_08_abg",
      "g_v2_routine_card_08_lactate"
    ],
    "g_card08_labs": [
      "g_r9_card_08_hemograma",
      "g_r9_card_08_renal",
      "coagulograma",
      "g_card08_blood_reservation_request"
    ]
  },
  "studyOrderGroups": {
    "g_v2_routine_card_08_gas_lactate": [
      "g_v2_routine_card_08_abg",
      "g_v2_routine_card_08_lactate"
    ],
    "g_card08_labs": [
      "g_r9_card_08_hemograma",
      "g_r9_card_08_renal",
      "coagulograma",
      "g_card08_blood_reservation_request"
    ]
  },
  "studyGasPanel": {
    "id": "g_v2_routine_card_08_gas_lactate",
    "abg": "g_v2_routine_card_08_abg",
    "lactate": "g_v2_routine_card_08_lactate"
  },
  "eq": {
    "v2_protocol_ecg": "g_card08_ecg",
    "v2_protocol_inr": "inr",
    "v2_protocol_coag": "coagulograma",
    "v2_protocol_creatinine": "creatinina",
    "v2_protocol_cbc": "g_r9_card_08_hemograma",
    "v2_protocol_hb": "g_r9_card_08_hemoglobina",
    "v2_protocol_platelets": "g_r9_card_08_plaquetas",
    "v2_protocol_renal": "g_r9_card_08_renal",
    "rx_torax": "g_v2_cxr_card_08",
    "peri_rx": "g_v2_cxr_card_08",
    "v2_protocol_cxr": "g_v2_cxr_card_08",
    "v2_protocol_neutrophils": "g_v2_routine_card_08_neutrophils",
    "v2_protocol_magnesium": "g_v2_routine_card_08_magnesium",
    "v2_protocol_aptt": "g_v2_routine_card_08_aptt",
    "v2_protocol_wbc": "g_v2_routine_card_08_wbc",
    "v2_protocol_urea": "g_v2_routine_card_08_urea",
    "v2_protocol_sodium": "g_v2_routine_card_08_sodium",
    "v2_protocol_potassium": "g_v2_routine_card_08_potassium",
    "v2_protocol_electrolytes": "g_v2_routine_card_08_electrolytes",
    "v2_protocol_abg": "g_v2_routine_card_08_abg",
    "v2_protocol_lactate": "g_v2_routine_card_08_lactate",
    "gasometria": "g_v2_routine_card_08_gas_lactate"
  }
};
