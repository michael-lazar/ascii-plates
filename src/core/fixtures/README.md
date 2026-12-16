# Plate fixtures

One `.plate` per format version a release or a build of main has written,
named for its version. They are frozen: never edit or regenerate one.
`format.test.ts` opens every one of them, and checks that the newest is
what the app writes today, byte for byte.

When `FORMAT_VERSION` goes up, add `v<N>.plate` for the new version: the
same picture as the others, plus whatever the new version added, written
by `serializePlate`. The test fails until it is there.
