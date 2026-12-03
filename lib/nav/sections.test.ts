import { describe, it, expect } from 'vitest'
import { getNavSections, navHrefs, titleForPath, isCollapsible, activeHrefAmong } from './sections'

describe('getNavSections — permisos del menú', () => {
  it('el abogado ve exactamente sus 2 pantallas y ninguna más', () => {
    const hrefs = navHrefs(getNavSections('abogado'))
    expect(hrefs).toEqual(['/tasks', '/properties/review'])
  })

  it('el abogado NO tiene entrada a las tasaciones: la API se las niega', () => {
    // No tiene ni un permiso `appraisal.*`. Mientras el menú se lo ofrecía, la
    // pantalla solo podía decirle "no tenés permiso": una puerta contra una
    // pared. Si alguna vez necesita ver la tasación de la propiedad que revisa,
    // va por lectura acotada desde la ficha, no por el listado completo.
    expect(navHrefs(getNavSections('abogado'))).not.toContain('/appraisals')
  })

  it('el abogado no lleva títulos de grupo (con 2 ítems, agrupar es ruido)', () => {
    const groups = getNavSections('abogado')
    expect(groups).toHaveLength(1)
    expect(groups[0].label).toBeNull()
  })

  it('el asesor ve las mismas 10 rutas de siempre más Inicio, Noticias, Referencias, Informes quincenales y Consultas (15)', () => {
    const hrefs = navHrefs(getNavSections('asesor'))
    expect(hrefs.sort()).toEqual([
      '/appraisal/new', '/appraisals', '/consultas', '/contacts', '/crm', '/inbox', '/informes', '/inicio',
      '/noticias', '/pipeline/new', '/properties', '/redes-sociales', '/referencias', '/tasks', '/visits',
    ])
  })

  it('Consultas va justo después del Inbox para asesor, coordinador, admin y dueño; el abogado no la ve', () => {
    for (const role of ['asesor', 'coordinador', 'admin', 'dueno'] as const) {
      const hrefs = navHrefs(getNavSections(role))
      expect(hrefs.indexOf('/consultas'), role).toBe(hrefs.indexOf('/inbox') + 1)
    }
    expect(navHrefs(getNavSections('abogado'))).not.toContain('/consultas')
  })

  it('Noticias vive en Marketing para los roles que ven Marketing (asesor, coordinador, admin, dueño)', () => {
    for (const role of ['asesor', 'coordinador', 'admin', 'dueno'] as const) {
      expect(navHrefs(getNavSections(role))).toContain('/noticias')
    }
    // El abogado no tiene Marketing → tampoco Noticias.
    expect(navHrefs(getNavSections('abogado'))).not.toContain('/noticias')
  })

  it('Referencias vive en Marketing para los roles que ven Marketing (asesor, coordinador, admin, dueño)', () => {
    for (const role of ['asesor', 'coordinador', 'admin', 'dueno'] as const) {
      expect(navHrefs(getNavSections(role))).toContain('/referencias')
    }
    // El abogado no tiene Marketing → tampoco Referencias.
    expect(navHrefs(getNavSections('abogado'))).not.toContain('/referencias')
  })

  it('Publicaciones vive en Marketing solo para admin, dueño y coordinador (los que deja pasar la API)', () => {
    for (const role of ['admin', 'dueno', 'coordinador'] as const) {
      const marketing = getNavSections(role).find((g) => g.label === 'Marketing')
      expect(navHrefs(marketing ? [marketing] : [])).toContain('/publicaciones')
    }
    for (const role of ['asesor', 'abogado', 'agent', 'viewer'] as const) {
      expect(navHrefs(getNavSections(role))).not.toContain('/publicaciones')
    }
  })

  it('"Avisos por identificar" ya no está en el menú de nadie (se conecta desde Consultas)', () => {
    for (const rol of ['admin', 'dueno', 'coordinador', 'asesor', 'abogado'] as const) {
      expect(navHrefs(getNavSections(rol))).not.toContain('/avisos')
    }
  })

  it('Limpieza: solo dueño y admin', () => {
    for (const r of ['admin', 'dueno'] as const) expect(navHrefs(getNavSections(r))).toContain('/crm/limpieza')
    for (const r of ['coordinador', 'asesor', 'abogado', 'agent', 'viewer'] as const) expect(navHrefs(getNavSections(r))).not.toContain('/crm/limpieza')
  })

  it('el asesor no ve administración, métricas ni avisos', () => {
    const hrefs = navHrefs(getNavSections('asesor'))
    expect(hrefs).not.toContain('/settings')
    expect(hrefs).not.toContain('/users')
    expect(hrefs).not.toContain('/metrics')
    expect(hrefs).not.toContain('/avisos')
    expect(hrefs).not.toContain('/properties/review')
  })

  it('el coordinador ve Consultas (ahí conecta los avisos) pero NO "Nueva tasación" ni administración', () => {
    const hrefs = navHrefs(getNavSections('coordinador'))
    expect(hrefs).toContain('/consultas')
    expect(hrefs).toContain('/properties/new')
    expect(hrefs).not.toContain('/appraisal/new')
    expect(hrefs).not.toContain('/settings')
    expect(hrefs).not.toContain('/users')
  })

  it('el coordinador ve Métricas (solo sus llamadas) pero no Embudos', () => {
    const hrefs = navHrefs(getNavSections('coordinador'))
    expect(hrefs).toContain('/metrics')
    expect(hrefs).not.toContain('/embudos')
  })

  it('el admin ve todo, incluida la revisión legal y las herramientas', () => {
    const hrefs = navHrefs(getNavSections('admin'))
    for (const h of [
      '/properties/review', '/metrics', '/embudos', '/users',
      '/settings', '/settings/notifications', '/settings/portals', '/settings/encuesta',
      '/admin/pipeline-test', '/admin/email-test', '/admin/ai-agent', '/admin/ai-usage',
    ]) expect(hrefs).toContain(h)
  })

  it('el dueño NO ve revisión legal (no tiene properties.review) pero sí métricas y usuarios', () => {
    const hrefs = navHrefs(getNavSections('dueno'))
    expect(hrefs).not.toContain('/properties/review')
    expect(hrefs).toContain('/metrics')
    expect(hrefs).toContain('/users')
  })

  it('el dueño sigue viendo "Nueva tasación" aunque no tenga appraisal.create (así está hoy)', () => {
    expect(navHrefs(getNavSections('dueno'))).toContain('/appraisal/new')
  })

  // Los roles heredados caen en el `default:` del switch de hoy. Si se quedaran
  // sin menú, un usuario legacy no podría navegar la plataforma.
  it.each(['agent', 'viewer'] as const)('el rol heredado %s conserva el menú base sin nada de administración', role => {
    const hrefs = navHrefs(getNavSections(role))
    expect(hrefs).toContain('/tasks')
    expect(hrefs).toContain('/inbox')
    expect(hrefs).toContain('/properties')
    expect(hrefs).not.toContain('/settings')
    expect(hrefs).not.toContain('/users')
    expect(hrefs).not.toContain('/metrics')
    expect(hrefs).not.toContain('/properties/review')
  })

  it.each(['admin', 'dueno', 'coordinador', 'asesor', 'abogado', 'agent', 'viewer'] as const)(
    'el menú de %s no repite ninguna ruta',
    role => {
      const hrefs = navHrefs(getNavSections(role))
      expect(new Set(hrefs).size).toBe(hrefs.length)
    },
  )

  it('solo el Inbox lleva contador', () => {
    for (const role of ['admin', 'coordinador', 'asesor'] as const) {
      const conBadge: string[] = []
      for (const g of getNavSections(role)) {
        for (const e of g.entries) {
          if (isCollapsible(e)) {
            for (const i of e.items) if (i.badge) conBadge.push(i.href)
          } else if (e.badge) conBadge.push(e.href)
        }
      }
      expect(conBadge).toEqual(['/inbox'])
    }
  })

  it('el abogado no tiene Inicio: su entrada sigue siendo la revisión legal', () => {
    expect(navHrefs(getNavSections('abogado'))).not.toContain('/inicio')
  })

  it.each(['admin', 'dueno', 'coordinador', 'asesor'] as const)('%s entra por Inicio', role => {
    expect(navHrefs(getNavSections(role))[0]).toBe('/inicio')
  })

  it('toda entrada desplegable tiene al menos un hijo visible', () => {
    for (const role of ['admin', 'dueno', 'coordinador', 'asesor', 'abogado'] as const) {
      for (const g of getNavSections(role)) {
        for (const e of g.entries) {
          if (isCollapsible(e)) expect(e.items.length).toBeGreaterThan(0)
        }
      }
    }
  })
})

describe('titleForPath', () => {
  const admin = getNavSections('admin')

  it('acierta la ruta exacta', () => {
    expect(titleForPath(admin, '/properties/new')).toEqual({ section: 'Propiedades', title: 'Nueva' })
  })

  it('una subruta de un ítem de DESPLEGABLE no hereda el hermano específico — cae en el nombre del desplegable', () => {
    // Antes: { section: 'Propiedades', title: 'Listado' } — la ficha de UNA
    // propiedad (que no es el listado) se mostraba como si fuera el listado.
    // Listado/Nueva/Revisión legal son pantallas DISTINTAS entre sí, así que
    // afirmar "Listado" acá era mentir. Ahora se dice lo más específico que
    // sigue siendo honesto: estás en Propiedades, pero no en ninguna de sus
    // pantallas conocidas.
    expect(titleForPath(admin, '/properties/abc-123')).toEqual({ section: null, title: 'Propiedades' })
  })

  it('el listado y la pantalla de un informe quincenal se titulan con el área del menú (no el nombre de la empresa)', () => {
    expect(titleForPath(admin, '/informes/abc-123')).toEqual({ section: null, title: 'Propiedades' })
    expect(titleForPath(getNavSections('asesor'), '/informes')).toEqual({ section: null, title: 'Informes quincenales' })
  })

  it('un ítem suelto SÍ hereda su propia etiqueta en una subruta — su etiqueta ya nombra toda el área', () => {
    // A diferencia de un desplegable, un ítem suelto (sin hermanos que sean
    // pantallas distintas) es el único punto de entrada a esa área: su
    // etiqueta describe el área completa, no una pantalla específica dentro
    // de ella, así que sigue siendo honesta en la ficha de un contacto.
    expect(titleForPath(admin, '/contacts/abc-123')).toEqual({ section: null, title: 'Contactos' })
  })

  it('un ítem suelto no tiene sección', () => {
    expect(titleForPath(admin, '/crm')).toEqual({ section: null, title: 'CRM' })
  })

  it('una ruta huérfana con título propio en EXTRA_TITLES no cae en el nombre de la casa', () => {
    // Antes: { section: null, title: 'Diego Ferreyra Inmobiliaria' } — /mi-perfil
    // no está en ningún menú, así que cualquier subruta desconocida caía en el
    // nombre de la empresa, un título sin relación con dónde está el usuario.
    // Ahora tiene título propio (única fuente: EXTRA_TITLES en sections.ts).
    expect(titleForPath(admin, '/mi-perfil')).toEqual({ section: null, title: 'Mi perfil' })
  })

  it('una ficha de deal (/pipeline/[id]) no está en el menú pero se declara honesta como CRM', () => {
    expect(titleForPath(admin, '/pipeline/xyz-789')).toEqual({ section: null, title: 'CRM' })
  })

  it('una ruta realmente desconocida (sin match de menú ni de EXTRA_TITLES) sigue cayendo en el nombre de la casa', () => {
    expect(titleForPath(admin, '/esto-no-existe')).toEqual({ section: null, title: 'Diego Ferreyra Inmobiliaria' })
  })

  it('/properties/review gana sobre /properties por ser el prefijo más largo (coincidencia exacta, no se degrada)', () => {
    expect(titleForPath(admin, '/properties/review')).toEqual({ section: 'Propiedades', title: 'Revisión legal' })
  })

  it('/appraisals/[id] (ficha de UNA tasación) cae en el nombre del desplegable, no en "Historial"', () => {
    expect(titleForPath(admin, '/appraisals/abc-123')).toEqual({ section: null, title: 'Tasaciones' })
  })
})

describe('titleForPath — el abogado, que tiene otro menú', () => {
  const abogado = getNavSections('abogado')

  it('la ficha de una propiedad NO cae en el nombre de la empresa', () => {
    // Es LA pantalla donde el abogado trabaja: entra desde Revisión legal. Su
    // menú no tiene /properties (solo /properties/review, que no matchea la
    // ficha), así que caía en el título de último recurso.
    expect(titleForPath(abogado, '/properties/abc-123')).toEqual({ section: null, title: 'Propiedades' })
  })

  it('su pantalla de revisión legal sigue ganando por ser la coincidencia exacta', () => {
    expect(titleForPath(abogado, '/properties/review')).toEqual({ section: null, title: 'Revisión legal' })
  })

  it('las tasaciones ya no están en su menú, así que no hay título que acertar', () => {
    // Antes su ítem suelto decía "Historial" y ese nombre se derramaba sobre la
    // ficha de UNA tasación. Ahora el ítem no existe: la API le niega el área
    // entera, así que estas rutas son inalcanzables para él y caen al título de
    // último recurso. Se fija acá para que quede claro que es consecuencia del
    // cierre de permisos y no un título perdido.
    expect(navHrefs(abogado)).not.toContain('/appraisals')
  })

  it('el arreglo de /properties no le cambia el título a los demás roles', () => {
    // EXTRA_TITLES solo se consulta cuando NINGÚN ítem del menú matchea. Para
    // admin/coordinador el desplegable "Propiedades" sigue resolviéndolo, y el
    // asesor conserva su etiqueta propia.
    expect(titleForPath(getNavSections('admin'), '/properties/abc-123')).toEqual({ section: null, title: 'Propiedades' })
    expect(titleForPath(getNavSections('asesor'), '/properties/abc-123')).toEqual({ section: null, title: 'Mis propiedades' })
  })
})

describe('activeHrefAmong', () => {
  const hermanos = ['/properties', '/properties/new', '/properties/review']

  it('la ruta exacta gana aunque también sea prefijo de otro hermano', () => {
    // Antes del fix, /properties (prefijo) y /properties/new (exacto)
    // "matcheaban" los dos por separado — acá tiene que ganar uno solo.
    expect(activeHrefAmong(hermanos, '/properties/new')).toBe('/properties/new')
  })

  it('entre dos prefijos, gana el más largo', () => {
    // No hay coincidencia exacta acá (ninguno de los hermanos es
    // '/properties/new/foto-1'), así que compiten como prefijos.
    expect(activeHrefAmong(hermanos, '/properties/new/foto-1')).toBe('/properties/new')
  })

  it('una subruta de la raíz cae en la raíz cuando es el único que matchea', () => {
    expect(activeHrefAmong(hermanos, '/properties/abc-123')).toBe('/properties')
  })

  it('devuelve null si ningún hermano matchea', () => {
    expect(activeHrefAmong(hermanos, '/crm')).toBeNull()
  })

  it('devuelve null con la lista vacía', () => {
    expect(activeHrefAmong([], '/properties')).toBeNull()
  })
})
