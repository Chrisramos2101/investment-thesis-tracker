import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import thesisRouter from "./theses";
import researchRouter from "./research";
import usersRouter from "./users";
import marketRouter from "./market";
import classroomRouter from "./classroom";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(classroomRouter);
router.use(thesisRouter);
router.use(researchRouter);
router.use(usersRouter);
router.use(marketRouter);

export default router;
