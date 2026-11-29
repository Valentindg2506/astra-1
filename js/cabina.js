import * as THREE from 'three';
import { CARGA_AVISO } from './nave.js';
import { Plasma } from './plasma.js';
import { dibujarVuelo, dibujarActitud, dibujarMando, dibujarMotor, dibujarOrbita } from './pantallas.js';

// Cubierta de vuelo de la lanzadera, en metros. La cámara (los ojos del comandante) está en el origen y
// mira hacia -Z. Como en la real: seis ventanas delanteras, dos en el techo y dos traseras hacia la bahía
// de carga; salpicadero con una fila de pantallas, panel de techo, paneles laterales y consola central,
// todo cubierto de interruptores.
const REFRESCO_PANTALLAS = 0.1;
const FRENTE = -1.3;
const FONDO = 1.6;
const SUELO = -1.35;
const TECHO = 1.15;
const ANCHO = 3.8;

function lienzo(ancho, alto, dibujar) {
  const elemento = Object.assign(document.createElement('canvas'), { width: ancho, height: alto });
  dibujar(elemento.getContext('2d'), ancho, alto);
  const textura = new THREE.CanvasTexture(elemento);
  textura.colorSpace = THREE.SRGBColorSpace;
  textura.anisotropy = 8;
  textura.wrapS = textura.wrapT = THREE.RepeatWrapping;
  return textura;
}

// Fondo de los paneles: placas oscuras atornilladas con sus rótulos. Los interruptores van encima, en 3D.
function dibujarPlacas(ctx, ancho, alto) {
  ctx.fillStyle = '#7b7f83';
  ctx.fillRect(0, 0, ancho, alto);
  for (let y = 8; y < alto - 60; y += 96) {
    for (let x = 8; x < ancho - 60; ) {
      const anchoPlaca = Math.min(90 + Math.floor(Math.random() * 3) * 60, ancho - 8 - x);
      ctx.fillStyle = '#2a2c2f';
      ctx.fillRect(x, y, anchoPlaca, 84);
      ctx.fillStyle = '#9a9a96';
      for (const [tx, ty] of [[x + 4, y + 4], [x + anchoPlaca - 8, y + 4], [x + 4, y + 78], [x + anchoPlaca - 8, y + 78]]) ctx.fillRect(tx, ty, 3, 3);
      ctx.fillStyle = '#e8e8e2';
      for (let cx = x + 12; cx < x + anchoPlaca - 20; cx += 30) {
        ctx.fillRect(cx, y + 12, 18, 4);
        ctx.fillRect(cx + 3, y + 68, 12, 3);
      }
      x += anchoPlaca + 10;
    }
  }
}

// Panel de avisos (annunciator): una rejilla de pilotos con rótulos. Unos pocos están encendidos.
function dibujarAvisos(ctx, ancho, alto) {
  ctx.fillStyle = '#16181b';
  ctx.fillRect(0, 0, ancho, alto);
  const colores = ['#ffb020', '#ff3b2e', '#4be07a', '#f2f2e8'];
  for (let fila = 0; fila < 4; fila++) {
    for (let columna = 0; columna < 16; columna++) {
      const x = 6 + columna * (ancho / 16);
      const y = 6 + fila * (alto / 4);
      const encendido = Math.random() < 0.18;
      ctx.fillStyle = encendido ? colores[Math.floor(Math.random() * colores.length)] : '#2c2f33';
      ctx.fillRect(x, y, ancho / 16 - 10, alto / 4 - 10);
      ctx.fillStyle = encendido ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.18)';
      ctx.fillRect(x + 6, y + alto / 8 - 6, ancho / 16 - 22, 3);
    }
  }
}

// Teclado de los ordenadores de a bordo: teclas claras con un rótulo oscuro.
function dibujarTeclado(ctx, ancho, alto) {
  ctx.fillStyle = '#25282c';
  ctx.fillRect(0, 0, ancho, alto);
  for (let fila = 0; fila < 8; fila++) {
    for (let columna = 0; columna < 6; columna++) {
      ctx.fillStyle = fila === 0 ? '#c9b98f' : '#d8d8d2';
      ctx.fillRect(10 + columna * 40, 10 + fila * 30, 32, 24);
      ctx.fillStyle = '#333';
      ctx.fillRect(18 + columna * 40, 20 + fila * 30, 16, 4);
    }
  }
}

// Disyuntores: filas apretadas de botones redondos, como los paneles del techo y de la pared trasera.
function dibujarDisyuntores(ctx, ancho, alto) {
  ctx.fillStyle = '#6e7276';
  ctx.fillRect(0, 0, ancho, alto);
  for (let y = 14; y < alto; y += 26) {
    for (let x = 14; x < ancho; x += 22) {
      if (Math.random() < 0.08) continue;
      ctx.fillStyle = '#1b1c1e';
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d7d7d0';
      ctx.fillRect(x - 6, y + 9, 12, 2);
    }
  }
}

// Interruptores de palanca en 3D, repartidos en grupos sobre la cara de un panel. La cara es el plano XY
// del grupo que se devuelve, con +Z hacia la cabina. Todos los interruptores de un panel forman una sola malla.
function interruptores(ancho, alto) {
  const posiciones = [];
  for (let y = -alto / 2 + 0.05; y < alto / 2 - 0.03; y += 0.075) {
    let enGrupo = 0;
    for (let x = -ancho / 2 + 0.04; x < ancho / 2 - 0.03; x += 0.045) {
      if (enGrupo > 3 + Math.random() * 4) {
        enGrupo = 0;
        continue; // hueco entre grupos
      }
      posiciones.push([x, y, Math.random() < 0.5 ? 0.5 : -0.5]);
      enGrupo++;
    }
  }
  const base = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.011, 0.012, 0.008, 10).rotateX(Math.PI / 2).translate(0, 0, 0.004), metal, posiciones.length);
  const palanca = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0025, 0.0035, 0.032, 6).translate(0, 0.016, 0).rotateX(Math.PI / 2).translate(0, 0, 0.007), brillante, posiciones.length);
  const matriz = new THREE.Matrix4();
  posiciones.forEach(([x, y, inclinacion], i) => {
    base.setMatrixAt(i, matriz.makeTranslation(x, y, 0));
    palanca.setMatrixAt(i, matriz.makeRotationX(inclinacion).setPosition(x, y, 0));
  });
  return new THREE.Group().add(base, palanca);
}

// Página genérica de una pantalla de la lanzadera (sistemas), para las pantallas que no muestran datos del juego.
function dibujarPaginaSistemas(ctx, ancho, alto) {
  ctx.fillStyle = '#04080a';
  ctx.fillRect(0, 0, ancho, alto);
  ctx.fillStyle = '#5fe08f';
  ctx.font = '22px monospace';
  ctx.fillText('SYS SUMM', 16, 30);
  const sistemas = ['FCS', 'DPS', 'MPS', 'OMS', 'RCS', 'APU', 'HYD', 'EPS', 'ECLSS', 'CRT'];
  sistemas.forEach((sistema, fila) => {
    ctx.fillStyle = fila % 3 ? '#3fa06a' : '#5fe08f';
    ctx.fillText(`${sistema.padEnd(6)} ${(Math.random() * 999).toFixed(0).padStart(3)}  ${(Math.random() * 99).toFixed(1)}`, 16, 64 + fila * 30);
  });
}

const panelGris = new THREE.MeshStandardMaterial({ map: lienzo(1024, 512, dibujarPlacas), roughness: 0.7, metalness: 0.2 });
panelGris.map.repeat.set(2, 1);
const pared = new THREE.MeshStandardMaterial({ color: 0xbdbab1, roughness: 0.9 });
const marco = new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.6, metalness: 0.3 });
const oscuro = new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.6, metalness: 0.3 });
const metal = new THREE.MeshStandardMaterial({ color: 0x8a8f96, roughness: 0.35, metalness: 0.8 });
const brillante = new THREE.MeshStandardMaterial({ color: 0xe6e6e0, roughness: 0.25, metalness: 0.9 });
const avisos = new THREE.MeshBasicMaterial({ map: lienzo(1024, 256, dibujarAvisos), toneMapped: false });
const teclado = new THREE.MeshStandardMaterial({ map: lienzo(256, 256, dibujarTeclado), roughness: 0.6 });
const disyuntores = new THREE.MeshStandardMaterial({ map: lienzo(1024, 512, dibujarDisyuntores), roughness: 0.7, metalness: 0.2 });
const tapiceria = new THREE.MeshStandardMaterial({ color: 0x3b4250, roughness: 0.95 });
const cristalOscuro = new THREE.MeshStandardMaterial({ color: 0x141a22, roughness: 0.08, metalness: 0.9 });
const paginaSistemas = new THREE.MeshBasicMaterial({ map: lienzo(512, 384, dibujarPaginaSistemas), toneMapped: false });

function caja(ancho, alto, fondo, material, x = 0, y = 0, z = 0) {
  const malla = new THREE.Mesh(new THREE.BoxGeometry(ancho, alto, fondo), material);
  malla.position.set(x, y, z);
  return malla;
}

function cilindro(radio, alto, material, y = 0) {
  const malla = new THREE.Mesh(new THREE.CylinderGeometry(radio, radio, alto, 16), material);
  malla.position.y = y;
  return malla;
}

function luzIndicadora(color) {
  return new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.045, 0.02), new THREE.MeshStandardMaterial({ color: 0x111111, emissive: color, emissiveIntensity: 0 }));
}

// Contorno cerrado a partir de una lista de puntos [x, y].
function contorno(puntos, Clase = THREE.Path) {
  const camino = new Clase();
  puntos.forEach(([x, y], i) => (i ? camino.lineTo(x, y) : camino.moveTo(x, y)));
  return camino;
}

// Pared plana con huecos (las ventanas), con grosor.
function paredConVentanas(ancho, alto, huecos, material = pared) {
  const forma = contorno([[-ancho / 2, -alto / 2], [ancho / 2, -alto / 2], [ancho / 2, alto / 2], [-ancho / 2, alto / 2]], THREE.Shape);
  forma.holes.push(...huecos);
  return new THREE.Mesh(new THREE.ExtrudeGeometry(forma, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 }), material);
}

// Ventana trapezoidal, más ancha abajo, como las delanteras de la lanzadera.
function trapecio(centro, anchoAbajo, anchoArriba, abajo, arriba) {
  return contorno([[centro - anchoAbajo / 2, abajo], [centro + anchoAbajo / 2, abajo], [centro + anchoArriba / 2, arriba], [centro - anchoArriba / 2, arriba]]);
}

export class Cabina {
  constructor(direccionSol) {
    this.escena = new THREE.Scene();
    this.camara = new THREE.PerspectiveCamera(70, 1, 0.02, 20);
    this.direccionSol = direccionSol;
    this.esperaPantallas = 0;

    this.sol = new THREE.DirectionalLight(0xfff4e0, 2.5);
    const lampara = new THREE.PointLight(0xffe8c8, 1.5, 5);
    lampara.position.set(0, 0.9, 0.3);
    // Resplandor anaranjado del plasma que entra por las ventanas durante la reentrada.
    this.resplandor = new THREE.PointLight(0xff7a3a, 0, 6);
    this.resplandor.position.set(0, 0.1, FRENTE - 0.4);
    // Focos cálidos que iluminan el salpicadero desde arriba, como los de la cabina real.
    const foco = new THREE.PointLight(0xffd9a8, 1.2, 3);
    foco.position.set(0, 0.2, FRENTE + 0.6);
    this.escena.add(this.sol, lampara, foco, this.resplandor, new THREE.AmbientLight(0xffffff, 0.4));

    this.crearVentanas();
    this.crearParedes();
    this.crearSalpicadero();
    this.crearPanelDeTecho();
    this.crearPanelesLaterales();
    this.crearMandos();
    this.crearPuestoDePopa();
    this.crearAsiento(1.05);
  }

  // Las cuatro ventanas del frente. Las otras dos delanteras están en las paredes laterales.
  crearVentanas() {
    const frente = paredConVentanas(ANCHO, TECHO - SUELO, [
      trapecio(-1.35, 0.8, 0.6, -0.15, 0.5),
      trapecio(-0.47, 0.82, 0.7, -0.2, 0.55),
      trapecio(0.47, 0.82, 0.7, -0.2, 0.55),
      trapecio(1.35, 0.8, 0.6, -0.15, 0.5),
    ], marco);
    frente.position.set(0, (TECHO + SUELO) / 2, FRENTE);
    this.escena.add(frente);
  }

  crearParedes() {
    for (const lado of [-1, 1]) {
      // Al girar cada pared hacia su lado, la ventana tiene que caer siempre hacia delante.
      const lateral = paredConVentanas(FONDO - FRENTE, TECHO - SUELO, [trapecio(lado * 0.95, 0.6, 0.45, 0, 0.5)]);
      lateral.rotation.y = lado * Math.PI / 2;
      lateral.position.set(lado * ANCHO / 2, (TECHO + SUELO) / 2, (FRENTE + FONDO) / 2);
      this.escena.add(lateral);
    }
    this.escena.add(caja(ANCHO, 0.1, FONDO - FRENTE, pared, 0, SUELO, (FRENTE + FONDO) / 2));

    // Techo con las dos ventanas superiores, por detrás del panel de techo.
    const techo = paredConVentanas(ANCHO, FONDO - FRENTE, [
      contorno([[-0.75, 0], [-0.1, 0], [-0.1, 0.55], [-0.75, 0.55]]),
      contorno([[0.1, 0], [0.75, 0], [0.75, 0.55], [0.1, 0.55]]),
    ]);
    techo.rotation.x = Math.PI / 2;
    techo.position.set(0, TECHO, (FRENTE + FONDO) / 2);
    this.escena.add(techo);
  }

  // Salpicadero: visera arriba, una fila de nueve pantallas y, debajo, interruptores. Las cinco del centro
  // muestran los datos del vuelo; las de los extremos, páginas de sistemas.
  crearSalpicadero() {
    const panel = new THREE.Group();
    panel.position.set(0, -0.55, FRENTE + 0.25);
    panel.rotation.x = -0.25;
    panel.add(caja(ANCHO - 0.1, 0.85, 0.1, panelGris, 0, 0, -0.05));
    const fila = interruptores(ANCHO - 0.3, 0.4);
    fila.position.set(0, -0.2, 0);
    panel.add(fila);
    this.escena.add(panel, caja(ANCHO - 0.1, 0.05, 0.4, oscuro, 0, -0.1, FRENTE + 0.15)); // visera
    // Paneles de avisos sobre la visera, uno delante de cada piloto, inclinados hacia los ojos.
    for (const x of [-1.05, 1.05]) {
      const ceja = caja(1.1, 0.11, 0.02, avisos, x, -0.04, FRENTE + 0.22);
      ceja.rotation.x = -0.9;
      this.escena.add(ceja);
    }

    const dibujos = [dibujarVuelo, dibujarActitud, dibujarMando, dibujarMotor, dibujarOrbita];
    this.pantallas = [];
    for (let i = 0; i < 9; i++) {
      const x = (i - 4) * 0.405;
      const dibujar = dibujos[i - 2];
      let material = paginaSistemas;
      if (dibujar) {
        const elemento = Object.assign(document.createElement('canvas'), { width: 512, height: 384 });
        const textura = new THREE.CanvasTexture(elemento);
        textura.colorSpace = THREE.SRGBColorSpace;
        material = new THREE.MeshBasicMaterial({ map: textura, toneMapped: false });
        this.pantallas.push({ dibujar, ctx: elemento.getContext('2d'), textura });
      }
      const pantalla = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.27), material);
      pantalla.position.set(x, 0.2, 0.025);
      panel.add(caja(0.39, 0.3, 0.03, oscuro, x, 0.2, 0.005), pantalla);
    }

    // Luces de aviso sobre la visera, como la «alarma maestra»: alarma, motor y piloto automático.
    this.luces = { alarma: luzIndicadora(0xff2020), motor: luzIndicadora(0x20ff60), automatico: luzIndicadora(0xffaa20) };
    Object.values(this.luces).forEach((luz, i) => {
      luz.position.set(-0.15 + i * 0.15, -0.06, FRENTE + 0.32);
      luz.rotation.x = -0.6;
      this.escena.add(luz);
    });
  }

  // El gran panel inclinado del techo, encima de las ventanas delanteras.
  crearPanelDeTecho() {
    const panel = caja(1.9, 0.95, 0.06, panelGris, 0, 0.95, FRENTE + 0.55);
    panel.rotation.x = 1.0;
    const filas = interruptores(1.8, 0.85);
    filas.position.z = 0.031;
    panel.add(filas);
    // Más atrás, el techo está cubierto de disyuntores.
    const techoDeDisyuntores = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.04, 0.6), [pared, pared, pared, disyuntores, pared, pared]);
    techoDeDisyuntores.position.set(0, TECHO - 0.06, 1.2);
    this.escena.add(panel, techoDeDisyuntores);
  }

  // Paneles laterales bajo las ventanillas, y consola central entre los dos asientos.
  crearPanelesLaterales() {
    for (const lado of [-1, 1]) {
      const panel = caja(0.06, 0.7, 1.4, panelGris, lado * (ANCHO / 2 - 0.25), -0.75, -0.55);
      panel.rotation.z = lado * 0.25;
      const filas = interruptores(1.3, 0.6);
      filas.rotation.y = -lado * Math.PI / 2;
      filas.position.x = -lado * 0.031;
      panel.add(filas);
      this.escena.add(panel, caja(0.4, 0.5, 1.4, pared, lado * (ANCHO / 2 - 0.2), -1.1, -0.55));
    }
    // Consola central con los teclados de los ordenadores de a bordo.
    const tecladoCentral = caja(0.32, 0.005, 0.32, teclado, 0.52, -0.787, -0.6);
    this.escena.add(caja(0.4, 0.06, 0.9, panelGris, 0.52, -0.82, -0.45), caja(0.4, 0.45, 0.9, pared, 0.52, -1.08, -0.45), tecladoCentral);
  }

  // Palanca de mando delante del asiento y acelerador a la izquierda. Se mueven con las órdenes del piloto.
  crearMandos() {
    this.palanca = new THREE.Group().add(
      cilindro(0.016, 0.22, metal, 0.11),
      cilindro(0.032, 0.12, oscuro, 0.27),
      new THREE.Mesh(new THREE.SphereGeometry(0.014), new THREE.MeshStandardMaterial({ color: 0xcc2222 })).translateY(0.34),
    );
    this.palanca.position.set(0.12, -0.95, -0.5);
    this.palancaAcelerador = new THREE.Group().add(cilindro(0.014, 0.2, metal, 0.1), caja(0.09, 0.04, 0.05, oscuro, 0, 0.2, 0));
    this.palancaAcelerador.position.set(-0.75, -0.8, -0.45);
    this.escena.add(this.palanca, this.palancaAcelerador, caja(0.06, 0.01, 0.3, oscuro, -0.75, -0.8, -0.45));
  }

  // Cubierta trasera: dos ventanillas hacia la bahía de carga y, debajo, el puesto del brazo robótico.
  crearPuestoDePopa() {
    const ventanillas = [-0.55, 0.55].map((x) => contorno([[x - 0.32, 0.1], [x + 0.32, 0.1], [x + 0.32, 0.52], [x - 0.32, 0.52]]));
    const trasera = paredConVentanas(ANCHO, TECHO - SUELO, ventanillas);
    trasera.position.set(0, (TECHO + SUELO) / 2, FONDO);
    const cristales = [-0.55, 0.55].map((x) => caja(0.64, 0.42, 0.02, cristalOscuro, x, (TECHO + SUELO) / 2 + 0.31, FONDO + 0.06));

    const consola = new THREE.Group();
    consola.position.set(0, -0.5, FONDO - 0.12);
    consola.rotation.x = 0.3;
    consola.add(caja(2.8, 0.7, 0.1, panelGris));
    for (const x of [-0.7, 0, 0.7]) {
      const pantalla = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.27), paginaSistemas);
      pantalla.position.set(x, 0.12, -0.06);
      pantalla.rotation.y = Math.PI;
      consola.add(caja(0.39, 0.3, 0.02, oscuro, x, 0.12, -0.05), pantalla);
    }
    this.escena.add(trasera, ...cristales, consola);
  }

  // Asiento del piloto, a la derecha del comandante.
  crearAsiento(x) {
    const asiento = new THREE.Group().add(
      caja(0.55, 0.14, 0.55, tapiceria, 0, -0.85, 0.1),
      caja(0.55, 0.85, 0.12, tapiceria, 0, -0.38, 0.4),
      caja(0.3, 0.22, 0.1, tapiceria, 0, 0.14, 0.42), // reposacabezas
      caja(0.08, 0.5, 0.08, metal, 0, -1.1, 0.1),
    );
    asiento.position.x = x;
    asiento.rotation.x = -0.08;
    this.escena.add(asiento);
  }

  ajustarTamano(aspecto) {
    this.camara.aspect = aspecto;
    this.camara.updateProjectionMatrix();
  }

  actualizar(dt, nave, mando, orientacionCabeza) {
    this.camara.quaternion.copy(orientacionCabeza);
    this.sol.position.copy(this.direccionSol).applyQuaternion(nave.orientacion.clone().invert());

    this.palanca.rotation.set(mando.cabeceo * 0.35, -mando.guinada * 0.4, -mando.alabeo * 0.35);
    this.palancaAcelerador.rotation.x = 0.5 - nave.potencia;
    this.resplandor.intensity = Plasma.intensidad(nave) * (5 + Math.random() * 3);

    this.luces.alarma.material.emissiveIntensity = nave.cargaAerodinamica > CARGA_AVISO || nave.estado === 'destruida' ? 3 : 0;
    this.luces.motor.material.emissiveIntensity = nave.empuje > 0 ? 3 : 0;
    this.luces.automatico.material.emissiveIntensity = nave.modo === 'automatico' ? 3 : 0;

    this.esperaPantallas -= dt;
    if (this.esperaPantallas > 0) return;
    this.esperaPantallas = REFRESCO_PANTALLAS;
    for (const pantalla of this.pantallas) {
      pantalla.dibujar(pantalla.ctx, nave, mando);
      pantalla.textura.needsUpdate = true;
    }
  }

  dibujar(renderer) {
    renderer.clearDepth();
    renderer.render(this.escena, this.camara);
  }
}
