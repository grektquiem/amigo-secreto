-- =====================================================================
-- Amigos · Prueba del algoritmo de sorteo
-- SOLO para un proyecto de PRUEBA (o producción: no escribe ni borra nada,
-- solo llama a amigos_private.generar_desarreglo con uuids inventados).
-- Para n = 3..12 corre el algoritmo 100 veces y comprueba:
--   1) nadie se saca a sí mismo,
--   2) cada uno da exactamente una vez y recibe exactamente una vez,
--   3) los que dan y los que reciben son una permutación de la entrada.
-- Además: n = 2 (debe dar A->B y B->A) y entradas inválidas (vacío, 1, null, repetidos)
-- que deben lanzar SQLSTATE 22023.
-- NOTA (intencional): el algoritmo genera un ciclo ÚNICO (se baraja y cada uno da al
-- siguiente). Por eso con n >= 3 nunca hay parejas que se regalen entre sí (A->B y B->A).
-- Termina con RAISE NOTICE del total de casos OK, o RAISE EXCEPTION si algo falla.
-- Ejecutar DESPUÉS de 01_esquema.sql, en el SQL Editor (rol postgres).
-- =====================================================================

do $$
declare
  c_iteraciones constant integer := 100;
  v_n        integer;
  v_iter     integer;
  v_ids      uuid[];
  v_sorted   uuid[];
  v_dan      uuid[];
  v_reciben  uuid[];
  v_filas    integer;
  v_propios  integer;
  v_dist_g   integer;
  v_dist_r   integer;
  v_ok       integer := 0;
  v_ok2      integer := 0;
  v_a        uuid;
  v_b        uuid;
  v_fallo    boolean;
begin
  for v_n in 3..12 loop
    for v_iter in 1..c_iteraciones loop
      select array_agg(gen_random_uuid()) into v_ids from generate_series(1, v_n);
      select array_agg(x order by x) into v_sorted from unnest(v_ids) x;

      select count(*),
             count(*) filter (where g.giver_id = g.receiver_id),
             count(distinct g.giver_id),
             count(distinct g.receiver_id),
             array_agg(g.giver_id order by g.giver_id),
             array_agg(g.receiver_id order by g.receiver_id)
        into v_filas, v_propios, v_dist_g, v_dist_r, v_dan, v_reciben
        from amigos_private.generar_desarreglo(v_ids) g;

      assert v_filas = v_n,           format('n=%s iter=%s: hay %s filas, se esperaban %s', v_n, v_iter, v_filas, v_n);
      assert v_propios = 0,           format('n=%s iter=%s: %s persona(s) se sacaron a sí mismas', v_n, v_iter, v_propios);
      assert v_dist_g = v_n,          format('n=%s iter=%s: alguien da más de una vez o no da', v_n, v_iter);
      assert v_dist_r = v_n,          format('n=%s iter=%s: alguien recibe más de una vez o no recibe', v_n, v_iter);
      assert v_dan = v_sorted,        format('n=%s iter=%s: los que dan no son una permutación de la entrada', v_n, v_iter);
      assert v_reciben = v_sorted,    format('n=%s iter=%s: los que reciben no son una permutación de la entrada', v_n, v_iter);

      v_ok := v_ok + 1;
    end loop;
  end loop;

  -- n = 2: solo hay una solución posible, A->B y B->A
  for v_iter in 1..c_iteraciones loop
    v_a := gen_random_uuid();
    v_b := gen_random_uuid();
    select count(*) into v_filas
      from amigos_private.generar_desarreglo(array[v_a, v_b]) g
     where (g.giver_id = v_a and g.receiver_id = v_b) or (g.giver_id = v_b and g.receiver_id = v_a);
    assert v_filas = 2, format('n=2 iter=%s: el resultado no es A->B y B->A', v_iter);
    v_ok2 := v_ok2 + 1;
  end loop;

  -- Entradas inválidas: array vacío, 1 persona y null deben lanzar SQLSTATE 22023
  v_fallo := false;
  begin
    perform * from amigos_private.generar_desarreglo(array[]::uuid[]);
  exception when others then v_fallo := (sqlstate = '22023');
  end;
  assert v_fallo, 'Con array vacío debía fallar con SQLSTATE 22023';

  v_fallo := false;
  begin
    perform * from amigos_private.generar_desarreglo(array[gen_random_uuid()]);
  exception when others then v_fallo := (sqlstate = '22023');
  end;
  assert v_fallo, 'Con 1 persona debía fallar con SQLSTATE 22023';

  v_fallo := false;
  begin
    perform * from amigos_private.generar_desarreglo(null::uuid[]);
  exception when others then v_fallo := (sqlstate = '22023');
  end;
  assert v_fallo, 'Con null debía fallar con SQLSTATE 22023';

  v_fallo := false;
  begin
    v_a := gen_random_uuid();
    perform * from amigos_private.generar_desarreglo(array[v_a, v_a, gen_random_uuid()]);
  exception when others then v_fallo := (sqlstate = '22023');
  end;
  assert v_fallo, 'Con ids repetidos debía fallar con SQLSTATE 22023';

  if v_ok <> 10 * c_iteraciones then
    raise exception 'Casos OK % de % esperados', v_ok, 10 * c_iteraciones;
  end if;

  if v_ok2 <> c_iteraciones then
    raise exception 'Casos n=2 OK % de % esperados', v_ok2, c_iteraciones;
  end if;

  raise notice 'PRUEBAS DE SORTEO OK: % de % casos (n = 3..12) + % de % casos n=2 + 4 casos de error (array vacío, 1, null, repetidos)',
    v_ok, 10 * c_iteraciones, v_ok2, c_iteraciones;
end $$;
