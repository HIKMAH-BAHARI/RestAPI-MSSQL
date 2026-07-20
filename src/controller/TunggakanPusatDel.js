const TunggakanModel = require('../models/tunggakanPusat')

const getTunggakanPusat = async (req, res) => {

    try{

        const { recordset } = await TunggakanModel.getTunggakanPusat()

        res.json({

            data: recordset

        })

    }catch(error){

        console.log(error)

        res.status(500).json({

            message:'Server Error',

            serverMessage:error.message

        })

    }

}

module.exports = {

    getTunggakanPusat

}