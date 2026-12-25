import test from "node:test";
import { autoplay } from "./autoplay.mjs";

test("Zufallspartien, Teil 2 von 3", () => {
  for (let i = 1; i < 201; i += 3)
    autoplay(2 + (i % 9), 100 + i, (c) => {
      if (i % 3 === 0) c.rounds.final.k = 2 + (i % 4);
      if (i % 5 === 0) c.rounds.final.on = false;
      if (i % 4 === 0) c.rounds.category.n = 2;
      c.diff = ["easy", "normal", "hard"][i % 3];
    });
});
